// The health checks. Each answers one question — "is this thing working, and how close
// is it to a limit?" — with a severity, a plain sentence, and (when it is not fine) what
// to do about it, written for someone who is not watching.
//
// All input arrives through OpsDeps (deps.ts), so the same code runs in GitHub Actions
// (the monitor), and under test. A check that cannot run returns `unknown` — a missing key
// or an unreachable API — and never raises an alert: "I could not look" is not "it is fine"
// and it is not "it is broken".
//
// The action text is written to be pasted to Claude: the owner's way of fixing things
// is to say what is wrong in a sentence, not to read a runbook.
import { STORE_PARTNER_DEALS, codesNeedingRecheck } from "../store-partner-deals";
import { HAND_UPDATED } from "../banlist";
import { mergeGallery, parseGallery } from "../fast-news/gallery";
import { isBanHeadline } from "../fast-news/parse-ban";
import { galleryOf, newsItems } from "../fast-news/riot-pages";
import { isBeforeLegacyRelease, LEGACY_SET_CODE } from "../sets/legacy";
import type { CheckResult, Severity, OpsArea } from "./types";
import type { OpsDeps } from "./deps";
import { SITE } from "./deps";
import {
  NEON_FREE_TRANSFER_BYTES,
  ageSeverity,
  ebayQuotaSeverity,
  gb,
  hoursSince,
  humanAge,
  neonUsage,
  pushSample,
  recentRatePerDay,
} from "./thresholds";
import { NeonApiError, endpointIdFromUrl, findProjectForEndpoint, projectUsage } from "./neon";
import { COUNTRIES } from "../country";
import { STORE_PLAN_LINK_SLA_HOURS, unlinkedTooLong } from "../store-plan";
import { FIREWALL_WANTED, firewallDrift, readFirewall } from "./firewall";
import { REPORTS_TOKEN_KEY, REPORT_FORM_PROJECTS, hasReportsToken, reportsTokenProjects, type ProjectEnv, type SharedEnv } from "./report-forms";
import { CLOSED_SHOPS_RAW_URL, parseClosedShops } from "../closed-shops";
import { AI_READS_RAW_URL, judgeReads, parseAiReads } from "../hq/ai-reads";

const iso = (d: OpsDeps) => d.now.toISOString();

function result(d: OpsDeps, r: Omit<CheckResult, "checkedAt">): CheckResult {
  return { ...r, checkedAt: iso(d) };
}

function unknown(d: OpsDeps, id: string, area: OpsArea, title: string, summary: string): CheckResult {
  return result(d, { id, area, title, severity: "unknown", summary });
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 240);

/** Run `fn` up to `tries` times, pausing between; a transient network failure should not become an alert. */
async function retry<T>(d: OpsDeps, fn: () => Promise<T>, tries = 3, gapMs = 15_000): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      if (i < tries - 1) await d.sleep(gapMs);
    }
  }
  throw last;
}

// ── Databases ───────────────────────────────────────────────────────────────

const QUOTA_WORDS = /quota|exceeded|data transfer|transfer limit|compute time/i;

export async function databaseReachable(d: OpsDeps): Promise<CheckResult> {
  const id = "db:operational";
  const title = "Main database answering";
  if (!d.db) return unknown(d, id, "databases", title, "No database connection from here.");
  const t0 = Date.now();
  try {
    await retry(d, () => d.db!.ping(), 2, 5_000);
  } catch (e) {
    const m = msg(e);
    const quota = QUOTA_WORDS.test(m);
    return result(d, {
      id,
      area: "databases",
      title,
      severity: "crit",
      summary: quota
        ? "The main database has hit its transfer allowance and is refusing connections."
        : `The main database is not answering (${m.slice(0, 120)}).`,
      action: quota
        ? "Tell Claude: \"perform a full migration to the next database, the current one is at its limit\". Until then, if PUBLIC_DATA_MODE is fallback or files, public pages keep working from the saved snapshot; accounts, alerts and checkout will not."
        : "Check the database project in the Neon console. If it is suspended or deleted, tell Claude: \"the main database is down, restore from the newest copy\".",
    });
  }
  const ms = Date.now() - t0;
  return result(d, {
    id,
    area: "databases",
    title,
    severity: ms > 4000 ? "warn" : "ok",
    summary: ms > 4000 ? `Slow: a trivial query took ${(ms / 1000).toFixed(1)} s.` : `Answering in ${ms} ms.`,
    action: ms > 4000 ? "Usually a cold start. If it stays slow for a day, tell Claude: \"the main database is slow\"." : undefined,
  });
}

export async function neonTransfer(d: OpsDeps, which: "operational" | "history"): Promise<CheckResult> {
  const id = `neon:${which}`;
  const title = which === "operational" ? "Main database: monthly transfer" : "History database: monthly transfer";
  const key = d.env.NEON_API_KEY;
  if (!key) {
    return unknown(d, id, "databases", title, "Not connected. Add a Neon API key to watch the monthly transfer limit (docs/ops-monitor.md).");
  }
  const url = d.databaseUrls[which];
  const ep = endpointIdFromUrl(url);
  if (!ep) return unknown(d, id, "databases", title, "This database's address is not a Neon address, so its usage cannot be looked up.");

  try {
    let projectId: string | null | undefined = d.state.neonProjects[ep];
    if (!projectId) {
      projectId = await findProjectForEndpoint(key, ep, d.fetch, d.env.NEON_ORG_ID);
      if (projectId) d.state.neonProjects[ep] = projectId;
    }
    if (!projectId) {
      return unknown(d, id, "databases", title, "Could not find this database among the projects the Neon key can see (set NEON_ORG_ID if it lives in an organisation).");
    }
    const u = await projectUsage(key, projectId, d.fetch);
    const limit = Number(d.env.NEON_TRANSFER_LIMIT_BYTES) || u.quotaBytes || NEON_FREE_TRANSFER_BYTES;

    const prev = d.state.samples[projectId] ?? [];
    const sample = { t: d.now.getTime(), b: u.usedBytes };
    const recent = recentRatePerDay(prev, sample);
    d.state.samples[projectId] = pushSample(prev, sample);

    const v = neonUsage({
      usedBytes: u.usedBytes,
      limitBytes: limit,
      periodStart: u.periodStart,
      periodEnd: u.periodEnd,
      now: d.now,
      recentBytesPerDay: recent,
    });

    const parts = [`${gb(u.usedBytes)} of ${gb(limit)} used (${Math.round(v.pct * 100)}%)`];
    if (v.burnPerDay != null) parts.push(`about ${gb(v.burnPerDay)} a day`);
    if (v.daysToExhaust != null && v.severity !== "ok") parts.push(`runs out in ~${v.daysToExhaust < 10 ? v.daysToExhaust.toFixed(1) : Math.round(v.daysToExhaust)} days`);
    if (v.daysLeftInPeriod != null) parts.push(`resets in ${Math.ceil(v.daysLeftInPeriod)} days`);

    let action: string | undefined;
    if (v.severity === "warn") {
      action =
        which === "operational"
          ? "It is on pace to run out before it resets. The lasting fix is to read less from it: tell Claude \"switch the site to files mode\" (PUBLIC_DATA_MODE=files). No action needed until it turns red."
          : "It is on pace to run out before it resets. Tell Claude \"the history database is filling up\".";
    } else if (v.severity === "crit") {
      action =
        which === "operational"
          ? "Close to the limit. Tell Claude now: \"perform a full migration to the next database, the current one is almost at its limit\" (about 15 minutes, no downtime)."
          : "Close to the limit. Tell Claude now: \"migrate the history database to the next one\".";
    }

    return result(d, {
      id,
      area: "databases",
      title,
      severity: v.severity,
      summary: parts.join(" · "),
      action,
      metric: { value: u.usedBytes, limit, unit: "bytes" },
    });
  } catch (e) {
    if (e instanceof NeonApiError && (e.status === 401 || e.status === 403)) {
      return result(d, {
        id,
        area: "databases",
        title,
        severity: "warn",
        summary: "Neon rejected the API key, so usage cannot be tracked.",
        action: "Create a new key in the Neon console (Account settings → API keys) and update NEON_API_KEY in GitHub secrets.",
      });
    }
    return unknown(d, id, "databases", title, `Could not read usage from Neon (${msg(e)}).`);
  }
}

export function publicSnapshot(d: OpsDeps): CheckResult {
  const id = "data:public-snapshot";
  const title = "Public price snapshot (what the site serves)";
  const at = d.repo?.publicSnapshotAt();
  if (!d.repo) return unknown(d, id, "databases", title, "Not checked from here.");
  const h = hoursSince(at ?? null, d.now);
  // In PUBLIC_DATA_MODE=files this snapshot IS the live prices, not a fallback. It was 36/72 h, so on 9 Dec a
  // 24-hour-old snapshot read green while the live label was red. Every scheduled import exports since 2026-12-09.
  const sev = ageSeverity(h, PRICE_STALE_WARN_H, PRICE_STALE_CRIT_H);
  return result(d, {
    id,
    area: "databases",
    title,
    severity: sev,
    summary: at ? `The price snapshot the site serves is ${humanAge(h)} old.` : "There is no saved copy of the prices.",
    action:
      sev === "ok"
        ? undefined
        : "The export after the price import has not run. price-freshness.yml re-exports and releases on its own every three hours; if this stays, tell Claude: \"the public data snapshot has stopped updating\".",
  });
}

// ── eBay ────────────────────────────────────────────────────────────────────

const EBAY_TOKEN_URL = "https://api.ebay.com/identity/v1/oauth2/token";
const EBAY_LIMIT_URL = "https://api.ebay.com/developer/analytics/v1_beta/rate_limit/?api_context=buy&api_name=Browse";

export async function ebayAuth(d: OpsDeps): Promise<{ check: CheckResult; token: string | null }> {
  const id = "ebay:auth";
  const title = "eBay API keys";
  const cid = d.env.EBAY_CLIENT_ID;
  const secret = d.env.EBAY_CLIENT_SECRET;
  if (!cid || !secret) {
    return { check: unknown(d, id, "ebay", title, "eBay keys are not available to this check."), token: null };
  }
  const basic = Buffer.from(`${cid}:${secret}`).toString("base64");
  try {
    const res = await retry(d, async () => {
      const r = await d.fetch(EBAY_TOKEN_URL, {
        method: "POST",
        headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
        body: "grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope",
      });
      if (r.status >= 500) throw new Error(`eBay ${r.status}`);
      return r;
    });
    if (res.ok) {
      const j = (await res.json().catch(() => ({}))) as { access_token?: string };
      return { check: result(d, { id, area: "ebay", title, severity: "ok", summary: "eBay accepts the app keys." }), token: j.access_token ?? null };
    }
    return {
      check: result(d, {
        id,
        area: "ebay",
        title,
        severity: "crit",
        summary: `eBay refused the app keys (HTTP ${res.status}). Live eBay prices and auctions will stop.`,
        action:
          "The keys were rotated or the app was suspended. Check developer.ebay.com → Application keys, then update EBAY_CLIENT_ID / EBAY_CLIENT_SECRET in Vercel and GitHub secrets. Or tell Claude: \"the eBay keys stopped working\".",
      }),
      token: null,
    };
  } catch (e) {
    return { check: unknown(d, id, "ebay", title, `Could not reach eBay (${msg(e)}).`), token: null };
  }
}

export async function ebayQuota(d: OpsDeps, token: string | null): Promise<CheckResult> {
  const id = "ebay:quota";
  const title = "eBay daily call allowance";
  if (!token) return unknown(d, id, "ebay", title, "Skipped: no eBay token.");
  try {
    const r = await d.fetch(EBAY_LIMIT_URL, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) return unknown(d, id, "ebay", title, `eBay's usage endpoint answered ${r.status}.`);
    const j = (await r.json()) as { rateLimits?: { resources?: { name?: string; rates?: { limit?: number; remaining?: number; reset?: string }[] }[] }[] };
    let rate: { limit?: number; remaining?: number; reset?: string } | undefined;
    for (const g of j.rateLimits ?? []) for (const res of g.resources ?? []) if (res.name === "buy.browse") rate = res.rates?.[0];
    const remaining = rate?.remaining ?? null;
    const limit = rate?.limit ?? null;
    const sev = ebayQuotaSeverity(remaining, limit);
    if (sev === "unknown" || remaining == null || limit == null) return unknown(d, id, "ebay", title, "eBay did not report a daily allowance.");
    return result(d, {
      id,
      area: "ebay",
      title,
      severity: sev,
      summary:
        sev === "ok"
          ? `${remaining.toLocaleString("en-US")} of ${limit.toLocaleString("en-US")} Browse calls left today.`
          : `Only ${remaining.toLocaleString("en-US")} of ${limit.toLocaleString("en-US")} Browse calls left today.`,
      action:
        sev === "ok"
          ? undefined
          : "Something besides the importer is spending the daily allowance, so live eBay prices on card pages may go blank. It refills at the daily reset. If it keeps happening, tell Claude: \"eBay's daily call allowance keeps running out\".",
      metric: { value: limit - remaining, limit, unit: "calls" },
    });
  } catch (e) {
    return unknown(d, id, "ebay", title, `Could not read the allowance (${msg(e)}).`);
  }
}

export async function ebayData(d: OpsDeps): Promise<CheckResult[]> {
  if (!d.db) return [];
  const out: CheckResult[] = [];
  try {
    const a = await d.db.auctions();
    const h = hoursSince(a.newestUpdate, d.now);
    const sev = a.count === 0 && a.newestUpdate == null ? "warn" : ageSeverity(h, 14, 36);
    out.push(
      result(d, {
        id: "ebay:auctions",
        area: "ebay",
        title: "Auction sweep",
        severity: sev,
        summary: a.newestUpdate ? `${a.count} live auctions; last refreshed ${humanAge(h)} ago.` : "No auctions stored yet.",
        action: sev === "ok" ? undefined : "The 4-hourly auction sweep is not landing. Tell Claude: \"the eBay auction sweep has stopped\".",
      }),
    );
  } catch (e) {
    out.push(unknown(d, "ebay:auctions", "ebay", "Auction sweep", `Could not read it (${msg(e)}).`));
  }
  if (d.db.featuredOldestPending) {
    try {
      // A member's listing should be checked by the next four-hourly sweep;
      // one waiting 12h means the check in scripts/import-ebay-auctions.ts is
      // not running (or eBay is refusing it), and a paying member is waiting.
      const at = await d.db.featuredOldestPending();
      const h = at ? hoursSince(at, d.now) : null;
      const sev = h == null ? "ok" : ageSeverity(h, 12, 24);
      out.push(
        result(d, {
          id: "ebay:featured",
          area: "ebay",
          title: "Members' featured listings",
          severity: sev,
          summary: h == null ? "Nothing waiting for an eBay check." : `Oldest listing waiting for its eBay check: ${humanAge(h)}.`,
          action: sev === "ok" ? undefined : "Premium members' featured listings are not being checked. Tell Claude: \"featured listings are stuck pending\".",
        }),
      );
    } catch (e) {
      out.push(unknown(d, "ebay:featured", "ebay", "Members' featured listings", `Could not read it (${msg(e)}).`));
    }
  }
  if (d.db.sisterAdOldestPending) {
    try {
      // A paid featured listing holds the seller's card for seven days; past
      // that Stripe releases it and the sale is lost. Warn at 3 days, red at 5.
      const at = await d.db.sisterAdOldestPending();
      const h = at ? hoursSince(at, d.now) : null;
      const sev = h == null ? "ok" : ageSeverity(h, 72, 120);
      out.push(
        result(d, {
          id: "ads:pending",
          area: "money",
          title: "Paid featured listings awaiting approval",
          severity: sev,
          summary: h == null ? "None waiting." : `Oldest paid listing waiting for approval: ${humanAge(h)}.`,
          action: sev === "ok" ? undefined : "A seller has paid for a featured listing and is waiting. Open riftcompare.com/admin/sister-ads and approve or reject it before the card hold expires at 7 days.",
        }),
      );
    } catch (e) {
      out.push(unknown(d, "ads:pending", "money", "Paid featured listings awaiting approval", `Could not read it (${msg(e)}).`));
    }
  }
  try {
    const at = await d.db.ebayAdsNewest();
    const h = hoursSince(at, d.now);
    const sev = ageSeverity(h, 36, 60);
    out.push(
      result(d, {
        id: "ebay:listings",
        area: "ebay",
        title: "eBay listings on card pages",
        severity: sev,
        summary: at ? `Refreshed ${humanAge(h)} ago.` : "No eBay listings stored.",
        action: sev === "ok" ? undefined : "The daily eBay pass is not refreshing listings. Tell Claude: \"eBay listings have gone stale\".",
      }),
    );
  } catch (e) {
    out.push(unknown(d, "ebay:listings", "ebay", "eBay listings on card pages", `Could not read it (${msg(e)}).`));
  }
  return out;
}

// ── Prices and scheduled jobs ───────────────────────────────────────────────

// Use the same thresholds for the database, live pages and exported prices.
// The recovery workflow can retry at 10h. Critical results enter the ops email at 14h.
export const PRICE_STALE_WARN_H = 10;
export const PRICE_STALE_CRIT_H = 14;

export async function priceFreshness(d: OpsDeps): Promise<CheckResult[]> {
  if (!d.db) return [];
  const out: CheckResult[] = [];
  try {
    // Only the markets the site serves (COUNTRIES). Retired markets keep old rows (NZ was 55 days stale on the
    // first live run) and must neither alarm nor hide a live market that has none.
    const found = new Map((await d.db.priceFreshness()).map((m) => [m.country, m]));
    const rows = (Object.keys(COUNTRIES) as string[]).map((country) => ({ country, newest: found.get(country)?.newest ?? null, h: hoursSince(found.get(country)?.newest ?? null, d.now) }));
    const stale = rows.filter((r) => ageSeverity(r.h, PRICE_STALE_WARN_H, PRICE_STALE_CRIT_H) !== "ok");
    const worst = rows.reduce<Severity>((w, r) => {
      const s = ageSeverity(r.h, PRICE_STALE_WARN_H, PRICE_STALE_CRIT_H);
      return s === "crit" ? "crit" : s === "warn" && w !== "crit" ? "warn" : w;
    }, "ok");
    out.push(
      result(d, {
        id: "data:prices",
        area: "data",
        title: "Store prices",
        severity: worst,
        summary: stale.length
          ? `Out of date: ${stale.map((r) => `${r.country} ${r.newest ? humanAge(r.h) : "no prices"}`).join(", ")}.`
          : `All ${rows.length} markets updated within ${humanAge(Math.max(...rows.map((r) => r.h)))}.`,
        action: worst === "ok" ? undefined : "The price import is not refreshing every market. Tell Claude: \"prices have stopped updating\".",
      }),
    );
  } catch (e) {
    out.push(unknown(d, "data:prices", "data", "Store prices", `Could not read them (${msg(e)}).`));
  }
  try {
    const at = await d.db.sealedNewest();
    const h = hoursSince(at, d.now);
    const sev = ageSeverity(h, PRICE_STALE_WARN_H, PRICE_STALE_CRIT_H);
    out.push(
      result(d, {
        id: "data:sealed",
        area: "data",
        title: "Sealed product prices",
        severity: sev,
        summary: at ? `Refreshed ${humanAge(h)} ago.` : "No sealed prices stored.",
        action: sev === "ok" ? undefined : "The sealed refresh is not landing. Tell Claude: \"sealed prices have stopped updating\".",
      }),
    );
  } catch (e) {
    out.push(unknown(d, "data:sealed", "data", "Sealed product prices", `Could not read them (${msg(e)}).`));
  }
  try {
    const at = await d.db.storeHealthNewest();
    const h = hoursSince(at, d.now);
    const sev = ageSeverity(h, 60, 108);
    out.push(
      result(d, {
        id: "data:store-health",
        area: "data",
        title: "Store scraper health check",
        severity: sev,
        summary: at ? `Last snapshot ${humanAge(h)} ago.` : "No store-health snapshots yet.",
        action: sev === "ok" ? undefined : "The store health check has stopped, so a broken scraper would go unnoticed. Tell Claude: \"the store health check has stopped\".",
      }),
    );
  } catch (e) {
    out.push(unknown(d, "data:store-health", "data", "Store scraper health check", `Could not read it (${msg(e)}).`));
  }
  return out;
}

export function historyFiles(d: OpsDeps): CheckResult {
  const id = "data:history";
  const title = "Daily price history";
  if (!d.repo) return unknown(d, id, "data", title, "Not checked from here.");
  const day = d.repo.newestHistoryDay();
  if (!day) return result(d, { id, area: "data", title, severity: "crit", summary: "There are no daily price-history files.", action: "Tell Claude: \"the price history files are missing\"." });
  const h = hoursSince(new Date(`${day}T23:59:59Z`), d.now);
  const sev = ageSeverity(h, 54, 102);
  return result(d, {
    id,
    area: "data",
    title,
    severity: sev,
    summary: `Newest day is ${day} (${humanAge(Math.max(0, h))} ago).`,
    action: sev === "ok" ? undefined : "Daily history is not being written, so charts will stop at the last day. Tell Claude: \"the daily price history has stopped\".",
  });
}

/**
 * The Gold and Diamond tools' files (scripts/build-gold.ts, DECISIONS.md 2026-12-25) on the three flagships, read from the live
 * sites because DexCompare and MTG Compare have no monitor of their own. The build step is never fatal to an import, so without
 * this the tools people pay for would stand still and nobody would know.
 */
export const GOLD_SITES = [
  { name: "RiftCompare", url: "https://riftcompare.com/api/gold/US" },
  { name: "DexCompare", url: "https://dexcompare.io/api/gold/US" },
  { name: "MTG Compare", url: "https://mtgcompare.app/api/gold/US" },
] as const;
export async function goldTools(d: OpsDeps): Promise<CheckResult> {
  const id = "data:gold-tools";
  const title = "Premium tools' data (Rift, Dex, MTG)";
  const read = await Promise.all(
    GOLD_SITES.map(async (s): Promise<{ name: string; sev: Severity; line: string }> => {
      try {
        const res = await retry(d, async () => {
          const r = await d.fetch(s.url, { headers: { "User-Agent": "RiftCompareOpsMonitor/1.0" } });
          if (r.status >= 500) throw new Error(`HTTP ${r.status}`);
          return r;
        });
        if (res.status === 404) return { name: s.name, sev: "crit", line: `${s.name} has no file` };
        if (!res.ok) return { name: s.name, sev: "unknown", line: `${s.name} answered HTTP ${res.status}` };
        const f = (await res.json()) as { through?: string; rows?: unknown[] };
        const rows = Array.isArray(f.rows) ? f.rows.length : 0;
        const h = hoursSince(new Date(`${f.through}T23:59:59Z`), d.now);
        // A file that cannot say its day, or holds nothing, is as dead as a missing one.
        const sev: Severity = !rows || !Number.isFinite(h) ? "crit" : ageSeverity(h, 60, 96);
        return { name: s.name, sev, line: `${s.name} ${rows} products, to ${f.through}` };
      } catch (e) {
        return { name: s.name, sev: "unknown", line: `${s.name} could not be reached (${msg(e)})` };
      }
    }),
  );
  const summary = `${read.map((r) => r.line).join("; ")}.`;
  if (read.every((r) => r.sev === "unknown")) return unknown(d, id, "data", title, summary);
  const sev: Severity = read.some((r) => r.sev === "crit") ? "crit" : read.some((r) => r.sev === "warn") ? "warn" : "ok";
  const bad = read.filter((r) => r.sev === "crit" || r.sev === "warn").map((r) => r.name).join(" and ");
  return result(d, {
    id,
    area: "data",
    title,
    severity: sev,
    summary,
    action: sev === "ok" ? undefined : `Members pay for these tools and they have stopped updating. Tell Claude: "the Gold tools' files stopped on ${bad}".`,
  });
}

// `scheduledSince`: when a job that used to be manual-only got its schedule. Its last run
// may be an old manual one, so the staleness clock starts at that time instead (a new
// schedule is not a job that stopped running). Set it whenever a schedule is added.
export const JOBS: { file: string; title: string; staleH: number; scheduledSince?: string }[] = [
  { file: "refresh-prices.yml", title: "Price import job", staleH: 14 }, // twice a day: amber once a run is missed (UX review, 2026-11-24)
  { file: "refresh-auctions.yml", title: "Auction sweep job", staleH: 16 },
  { file: "sealed-refresh.yml", title: "Sealed refresh job", staleH: 14 },
  { file: "store-health.yml", title: "Store health job", staleH: 36 },
  { file: "production-deploy.yml", title: "Daily release job", staleH: 40 },
  // Every three hours (2026-12-09): re-exports and releases when the live snapshot is at least 10 hours old.
  { file: "price-freshness.yml", title: "Price freshness self-heal job", staleH: 12, scheduledSince: "2026-12-10T00:00:00Z" },
  // Daily (2026-12-19, owner): decides ads / pop-ups on the growing sites from their visitors (traffic-gates branch).
  { file: "traffic-gates.yml", title: "Traffic gates job (ads and pop-ups by visitors)", staleH: 36, scheduledSince: "2026-12-19T00:00:00Z" },
  // Weekly (2026-10-15): a week and a day before it reads as late.
  { file: "promo-art.yml", title: "Promo art job (weekly)", staleH: 200 },
  // social-packs.yml left out since 2026-12-27: switched off with the automated reels and posts on 2026-12-20 (owner), so it no
  // longer runs and its staleness was a false red. Put the row back if the workflow is ever enabled again.
  // Daily (2026-10-27); a green no-op until the channel's secrets exist.
  { file: "telegram-deals.yml", title: "Telegram deals job", staleH: 36 },
  // Daily (2026-11-02); a green dry run until the Bluesky account's secrets exist.
  { file: "bluesky-post.yml", title: "Bluesky posts job", staleH: 36 },
  // Weekly (2026-10-30): the private growth report the weekly growth review reads.
  { file: "growth-report.yml", title: "Growth report job (weekly)", staleH: 200 },
  // Daily (2026-10-31): visitor reports from all twelve sites' `reports` branches.
  { file: "reports-triage.yml", title: "Reports triage job", staleH: 36 },
  // Daily (2026-11-01): Search Console demand for Compare Empire's eBay pass (its `demand` branch).
  { file: "sister-demand.yml", title: "Sister-site search demand job", staleH: 36 },
  // Twice a day (2026-11-01): the Pokémon section's only data source, its files
  // in data/pokemon. Missing from this list before, so its week of failures
  // while its Neon project was gone (2026-10-23) went unnoticed.
  { file: "pokemon-import.yml", title: "Pokémon import job", staleH: 36 },
  // Daily (2026-11-02): the sister sites' price alerts (lib/sister-alerts). Fails when a site
  // that has alerts could not be checked, so a broken feed shows here.
  { file: "sister-alerts.yml", title: "Sister-site price alerts job", staleH: 36 },
  // Marketing mail (2027-01-02): Wednesday to Sunday, and Mondays. Each fails when it cannot send, or when lib/marketing-health.ts stopped it.
  { file: "weekly-drop.yml", title: "Weekly price-drop email job", staleH: 96, scheduledSince: "2027-01-06T00:00:00Z" },
  { file: "watch-starter-send.yml", title: "Pick-one-to-watch email job (weekly)", staleH: 200, scheduledSince: "2027-01-04T00:00:00Z" },
  // Every three hours (2026-12-26): the same check on a DexCompare launch day; otherwise it reads the feed and stops. Fails when the feed cannot be read.
  { file: "launch-day-alerts.yml", title: "Launch-day price alerts job", staleH: 36, scheduledSince: "2026-12-27T00:00:00Z" },
  // Twice a day (2026-12-21): web push notifications for DexCompare's MSRP and pre-order pages (lib/web-push). Fails when the site's feed cannot be read.
  { file: "web-push.yml", title: "Web push alerts job", staleH: 36, scheduledSince: "2026-12-22T00:00:00Z" },
  // Daily (2026-12-09): Store spotlight numbers and next-four-weeks offers (lib/sister-ads/server.ts).
  { file: "spotlight-lifecycle.yml", title: "Store spotlight renewals job", staleH: 36, scheduledSince: "2026-12-10T00:00:00Z" },
  // Daily (2026-11-03): registers the Discord bot's commands and finishes its setup; a green no-op until its secrets exist.
  { file: "discord-commands.yml", title: "Discord bot setup job", staleH: 36, scheduledSince: "2026-11-03T00:49:00Z" },
  // Twice a day (2026-11-23): publishes the Sealed Sniper drops to servers that follow #sealed-sniper.
  { file: "discord-publish.yml", title: "Discord publish job", staleH: 36, scheduledSince: "2026-11-23T00:00:00Z" },
  // Daily (2026-12-07): the hub's giveaways room board, new rounds, last calls and winners (lib/discord/giveaway-room.ts).
  { file: "discord-giveaways.yml", title: "Discord giveaways room job", staleH: 36, scheduledSince: "2026-12-08T22:13:00Z" },
  // Monthly (2026-11-26): last month's Top deal hunters in the Discord hub (community plan move 3).
  { file: "discord-top-hunters.yml", title: "Discord top hunters job (monthly)", staleH: 800, scheduledSince: "2026-12-01T09:17:00Z" },
  // Weekly (2026-11-02): every site's store domains checked from outside (docs/store-vetting.md).
  { file: "store-vetting.yml", title: "Store vetting job (weekly)", staleH: 200 },
  // Weekly (2026-11-08): every site's outbound links; red when a tag is lost (lib/affiliate-gaps.ts).
  { file: "affiliate-gap-audit.yml", title: "Affiliate gap audit (weekly)", staleH: 200, scheduledSince: "2026-11-08T12:00:00Z" },
  // Weekly (2026-12-19, owner: no leakage): every live site in a real browser, five markets; red on any untagged buy link.
  { file: "affiliate-leak-audit.yml", title: "Affiliate leak audit (weekly)", staleH: 200, scheduledSince: "2026-12-20T19:47:00Z" },
  // After each production deploy (2026-11-13): the template SEO check against the live site
  // (seo-preview-gate.yml). Its runs belong to Vercel's bot, so GitHub emails nobody when one
  // fails: this row is how a failed gate is heard. Not on a clock of its own: it follows the
  // release, and a release the 12-hour build gate skips leaves a gap of up to two days.
  { file: "seo-preview-gate.yml", title: "After-deploy SEO check", staleH: 60 },
  // Weekly (2026-11-18): every priced TCGplayer single has a card page, prices fresh, pages fast (scripts/coverage-audit.ts).
  // Every two days (2026-11-18): a set's revealed cards from Riot's gallery, a no-op outside reveal season.
  { file: "set-reveals.yml", title: "New-set reveals job", staleH: 60, scheduledSince: "2026-11-19T05:37:00Z" },
  { file: "fast-news-watch.yml", title: "Fast news watch (Riot bans and reveals)", staleH: 30, scheduledSince: "2027-01-02T00:00:00Z" },
  { file: "coverage-audit.yml", title: "Riftbound coverage audit (weekly)", staleH: 200, scheduledSince: "2026-11-24T09:23:00Z" },
  // Weekly (2026-12-22): the public Hot 40 link Monday's Reddit post needs (/api/cron/hot-40, the hot-40 branch).
  { file: "hot-40.yml", title: "Hot 40 link job (weekly)", staleH: 200, scheduledSince: "2026-12-27T19:10:00Z" },
  // Daily (2026-12-07): every site's impressions against its frozen pre-update baseline (scripts/core-update-watch.ts).
  // A red site fails the run, so a core update hit shows here; docs/core-update-playbook.md says what to do.
  { file: "core-update-watch.yml", title: "Core update watch (daily)", staleH: 36, scheduledSince: "2026-12-08T08:41:00Z" },
  // Every six hours (2026-11-22): the five sites' giveaway draws, winner emails and redraws (lib/giveaway-run.ts).
  // Weekly (2027-01-02, owner): the Instagram post's +500 tickets (lib/giveaway-ig.ts).
  { file: "giveaway-instagram.yml", title: "Giveaway Instagram check job (weekly)", staleH: 200, scheduledSince: "2027-01-04T00:00:00Z" },
  { file: "giveaway-draw.yml", title: "Giveaway draw job", staleH: 18, scheduledSince: "2026-11-23T00:41:00Z" },
  // Hourly (2026-11-26): the QA guard walks every live site's core journeys after each release (scripts/qa-guard/).
  // Red here means the guard itself broke; a broken SITE is a `qa-guard` issue the daily fix session works.
  { file: "qa-guard.yml", title: "QA guard (live site journeys)", staleH: 30, scheduledSince: "2026-11-26T01:00:00Z" },
  // Daily (2027-01-02): the card lists and prices the iPhone scanner apps download (scanner-ios/, the scanner-packs branch).
  { file: "scanner-packs.yml", title: "Scanner app card lists job", staleH: 50, scheduledSince: "2027-01-02T23:10:00Z" },
  // 2026-12-22 (Bill: cut 95% of email): the weekly price-drop, watch-starter and checkout-recovery jobs lost their schedules.
];

export async function scheduledJobs(d: OpsDeps): Promise<CheckResult[]> {
  if (!d.github) return [];
  const out: CheckResult[] = [];
  for (const job of JOBS) {
    const id = `job:${job.file.replace(/\.yml$/, "")}`;
    try {
      const runs = await d.github.runs(job.file);
      if (!runs.length) {
        out.push(unknown(d, id, "site", job.title, "No runs found."));
        continue;
      }
      const done = runs.filter((r) => r.status === "completed" && r.conclusion && !["cancelled", "skipped", "neutral"].includes(r.conclusion));
      const failed = (r?: { conclusion: string | null }) => !!r && r.conclusion !== "success";
      const lastRun = runs[0]!.createdAt;
      // The staleness clock runs from the last SUCCESSFUL run. A run that fails still has a fresh
      // createdAt, so measuring from it hid a stopped import: Rift's price import failed every run from
      // 7 Dec 20:17 UTC (schema sync) and its clock still read as recent (2026-12-08 incident).
      const lastOk = done.find((r) => r.conclusion === "success")?.createdAt;
      const basis = lastOk ? new Date(lastOk) : lastRun;
      const since = job.scheduledSince ? new Date(job.scheduledSince) : null;
      const clockFrom = since && since.getTime() > basis.getTime() ? since : basis;
      const age = hoursSince(clockFrom, d.now);
      let sev: Severity = "ok";
      let summary = `Last ran ${humanAge(hoursSince(lastRun, d.now))} ago${done[0] ? ` (${done[0].conclusion})` : ""}${clockFrom !== basis ? "; its first scheduled run is due" : ""}.`;
      if (failed(done[0]) && failed(done[1])) {
        sev = "crit";
        summary = `Failed the last two times it ran (latest: ${done[0]!.conclusion}).`;
      } else if (age >= job.staleH * 2) {
        sev = "crit";
        summary = `Has not succeeded for ${humanAge(age)}.`;
      } else if (failed(done[0])) {
        sev = "warn";
        summary = `Its latest run failed (${done[0]!.conclusion}); it will be retried on schedule.`;
      } else if (age >= job.staleH) {
        sev = "warn";
        summary = `Has not succeeded for ${humanAge(age)}.`;
      }
      out.push(
        result(d, {
          id,
          area: "site",
          title: job.title,
          severity: sev,
          summary,
          action: sev === "ok" ? undefined : `Open the repository's Actions tab, or tell Claude: "${job.title.toLowerCase()} is failing".`,
        }),
      );
    } catch (e) {
      out.push(unknown(d, id, "site", job.title, `Could not read its runs (${msg(e)}).`));
    }
  }
  return out;
}

export async function deployState(d: OpsDeps): Promise<CheckResult> {
  const id = "deploy:production";
  const title = "Latest production build";
  if (!d.github) return unknown(d, id, "site", title, "Not checked from here.");
  try {
    const dep = await d.github.productionDeploy();
    if (!dep) return unknown(d, id, "site", title, "No production deployment found.");
    const h = hoursSince(dep.createdAt, d.now);
    if (dep.state === "failure" || dep.state === "error") {
      return result(d, {
        id,
        area: "site",
        title,
        severity: "crit",
        summary: `The latest production build failed (${dep.description || dep.state}). The site is still serving the version before it.`,
        action: "Tell Claude: \"the latest production build failed\". Nothing is down; new changes just are not live.",
      });
    }
    if ((dep.state === "in_progress" || dep.state === "pending" || dep.state === "queued") && h > 1) {
      return result(d, { id, area: "site", title, severity: "warn", summary: `A build has been ${dep.state.replace("_", " ")} for ${humanAge(h)}.`, action: "Tell Claude: \"a production build is stuck\"." });
    }
    return result(d, { id, area: "site", title, severity: "ok", summary: `Latest build: ${dep.state}, ${humanAge(h)} ago.` });
  } catch (e) {
    return unknown(d, id, "site", title, `Could not read it (${msg(e)}).`);
  }
}

// ── The live site ───────────────────────────────────────────────────────────

const PRICE_RE = /[$£€]\s?\d/;
/**
 * Pictures of pages people share, one of each kind that is drawn when it is asked for (their addresses are frozen). DexCompare and MTG
 * Compare have no monitor of their own, so their Hot 100, the link posted most, is asked for here too.
 */
const SHARED_PICTURES = [
  ...["/blog/riftbound-gift-guide-2026", "/sets/radiance", "/sets/radiance/gallery"].map((page) => `${SITE}${page}/opengraph-image`),
  "https://dexcompare.io/og/hot-100/us",
  "https://mtgcompare.app/og/hot-100/us",
];

export async function siteProbe(d: OpsDeps): Promise<CheckResult> {
  const id = "site:live";
  const title = "Live site";
  const pages: { path: string; json?: boolean; prices?: boolean }[] = [
    { path: "/", prices: true },
    { path: "/browse", prices: true },
    { path: "/price-guide", prices: true },
    { path: "/sealed", prices: true },
    { path: "/api/search?q=jinx", json: true },
  ];
  const problems: string[] = [];
  const slow: string[] = [];
  let worstMs = 0;
  for (const p of pages) {
    try {
      const t0 = Date.now();
      const r = await retry(
        d,
        async () => {
          const res = await d.fetch(`${SITE}${p.path}`, { headers: { "User-Agent": "RiftCompareOpsMonitor/1.0" } });
          if (res.status >= 500) throw new Error(`HTTP ${res.status}`);
          return res;
        },
        3,
        10_000,
      );
      const ms = Date.now() - t0;
      worstMs = Math.max(worstMs, ms);
      if (!r.ok) {
        problems.push(`${p.path} → HTTP ${r.status}`);
        continue;
      }
      const body = await r.text();
      if (p.json) {
        let n = 0;
        try {
          n = (JSON.parse(body).results ?? []).length;
        } catch {
          /* not JSON */
        }
        if (!n) problems.push(`${p.path} returned no results`);
      } else if (p.prices && !PRICE_RE.test(body)) {
        problems.push(`${p.path} loaded but shows no prices`);
      }
      if (ms > 8000) slow.push(`${p.path} ${(ms / 1000).toFixed(1)} s`);
    } catch (e) {
      problems.push(`${p.path} → ${msg(e)}`);
    }
  }
  if (problems.length) {
    const down = problems.length >= 3 || problems.some((p) => /→ (HTTP 5|fetch failed|Error)/.test(p));
    return result(d, {
      id,
      area: "site",
      title,
      severity: down ? "crit" : "warn",
      summary: `Problems: ${problems.slice(0, 4).join("; ")}.`,
      action: "Tell Claude: \"the live site is returning errors\" and paste this email.",
    });
  }
  if (slow.length) {
    return result(d, { id, area: "site", title, severity: "warn", summary: `Slow: ${slow.join(", ")}.`, action: "Usually a cold start or a slow database. If it persists, tell Claude: \"the site is slow\"." });
  }
  return result(d, { id, area: "site", title, severity: "ok", summary: `${pages.length} key pages load with prices (slowest ${(worstMs / 1000).toFixed(1)} s).` });
}

/**
 * The picture Reddit, Discord, X and Facebook draw for a link (DECISIONS.md 2026-12-23 "A picture's font travels with it"): one post, one
 * set and one gallery here, and the Hot 100 of DexCompare and MTG Compare. Each is asked for at an address of its own, so the CDN's day-old
 * copy cannot answer for a picture the site can no longer draw. Red, because nothing else shows it: the page itself looks right while its
 * links go out bare, or with the home page's picture in their own's place (lib/og/kit-og.tsx orHomePicture). Yellow for one that is too heavy
 * for WhatsApp (lib/og/jpeg.ts).
 */
const WHATSAPP_PICTURE_BYTES = 600_000;
export async function sharePictures(d: OpsDeps): Promise<CheckResult> {
  const id = "site:share-pictures";
  const title = "Pictures of shared links";
  const broken: string[] = [];
  const heavy: string[] = [];
  for (const url of SHARED_PICTURES) {
    const name = url.replace("https://", "");
    try {
      const r = await retry(
        d,
        async () => {
          const res = await d.fetch(`${url}?check=${d.now.getTime()}`, { headers: { "User-Agent": "RiftCompareOpsMonitor/1.0" } });
          if (res.status >= 500) throw new Error(`HTTP ${res.status}`);
          return res;
        },
        2,
        10_000,
      );
      const type = r.headers.get("content-type") ?? "";
      if (!r.ok) broken.push(`${name} → HTTP ${r.status}`);
      else if (r.redirected) broken.push(`${name} could not be drawn (the home page's picture stands in)`);
      else if (!type.startsWith("image/")) broken.push(`${name} is not a picture (${type || "no type"})`);
      else {
        const bytes = (await r.arrayBuffer()).byteLength;
        if (bytes >= WHATSAPP_PICTURE_BYTES) heavy.push(`${name} (${Math.round(bytes / 1000)} KB)`);
      }
    } catch (e) {
      broken.push(`${name} → ${msg(e)}`);
    }
  }
  if (broken.length) {
    return result(d, {
      id,
      area: "site",
      title,
      severity: "crit",
      summary: `A shared link does not show its own picture on Reddit, Discord, X or Facebook: ${broken.join("; ")}.`,
      action: "Tell Claude: \"the pictures of shared links are broken\" and paste this email. The pages themselves are fine; hold back link posts until it is fixed.",
    });
  }
  if (heavy.length) {
    return result(d, {
      id,
      area: "site",
      title,
      severity: "warn",
      summary: `WhatsApp asks for pictures under 600 KB and may show the link without a heavier one: ${heavy.join("; ")}.`,
      action: "Tell Claude: \"make these link pictures lighter\".",
    });
  }
  return result(d, { id, area: "site", title, severity: "ok", summary: `A blog post, a set, a gallery and the Hot 100 of DexCompare and MTG Compare each draw their picture.` });
}

// The live home page's "Prices updated Xh ago" label (8 Dec 2026). The data:prices check reads the database, which was
// fresh, while riftcompare.com/ said "1d ago" for hours: the home stats cache (lib/home-stats.ts, unstable_cache) outlived
// the 03:35 UTC release, because Vercel's Data Cache is shared across deployments and files mode skips the import's purge.
// This reads what visitors read, the freshnessAt the home page HTML carries, on the same lines as data:prices.
export async function liveFreshness(d: OpsDeps): Promise<CheckResult> {
  const id = "site:live-freshness";
  const title = "Live \"prices updated\" label";
  const res = await retry(d, () => d.fetch(`${SITE}/`, { headers: { "User-Agent": "RiftCompareOpsMonitor/1.0" } }), 3, 10_000);
  if (!res.ok) return unknown(d, id, "site", title, `The home page answered HTTP ${res.status}.`);
  const m = (await res.text()).match(/freshnessAt\\?"\s*:\s*\\?"(\d{4}-\d\d-\d\dT[\d:.]+Z)/);
  if (!m) return unknown(d, id, "site", title, "The home page carries no freshness time.");
  const at = new Date(m[1]!);
  const h = hoursSince(at, d.now);
  const sev = ageSeverity(h, PRICE_STALE_WARN_H, PRICE_STALE_CRIT_H);
  return result(d, {
    id,
    area: "site",
    title,
    severity: sev,
    summary: `riftcompare.com shows prices updated ${humanAge(h)} ago.`,
    action: sev === "ok" ? undefined : "price-freshness.yml re-exports and releases a stale snapshot every three hours on its own. If the snapshot check (data:public-snapshot) is fresh, the page cache is serving old figures: run maintenance task revalidate-now. Otherwise tell Claude: \"prices have stopped updating\".",
  });
}

// ── Partner data ────────────────────────────────────────────────────────────

/**
 * DexCompare's browse index (dexcompare.io/api/browse/<region>), which the Pokémon
 * section reads for its "Independent stores" lines (DECISIONS.md, 2026-10-15). The
 * section hides those lines quietly when the index cannot be read, so nothing on the
 * site would say they had gone: this does. Unreachable is grey (another site's outage,
 * nothing to do here); a format the section no longer understands is amber.
 */
// A listed Pokémon touchpoint (tests/pokemon-isolation.test.ts, docs/pokemon/README.md's removal table).
const POKEMON_PATH = "/pokemon";

// The Discord price bot (DECISIONS.md, "Discord price bot", 2026-10-27). Discord
// switches an Interactions Endpoint off by itself after it fails, and nobody would
// notice, so: is the endpoint deployed, does it have its key, and does it refuse an
// unsigned request with 401 (the answer Discord's own check expects)?
export async function discordBot(d: OpsDeps): Promise<CheckResult> {
  const id = "discord:bot";
  const title = "Discord price bot";
  const url = `${SITE}/api/discord/interactions`;
  try {
    const s = await retry(d, () => d.fetch(url), 2, 10_000);
    if (s.status === 404) return unknown(d, id, "site", title, "Not deployed yet (it arrives with the next release).");
    const st = (await s.json()) as { configured?: boolean };
    if (!st.configured) return unknown(d, id, "site", title, "Not set up: DISCORD_PUBLIC_KEY is not on the site.");
    const p = await retry(d, () => d.fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }), 2, 10_000);
    if (p.status === 401) return result(d, { id, area: "site", title, severity: "ok", summary: "The endpoint answers and checks Discord's signature." });
    return result(d, {
      id,
      area: "site",
      title,
      severity: "warn",
      summary: `The endpoint answered an unsigned request with ${p.status} instead of 401, so Discord may switch it off.`,
      action: "Tell Claude: \"the Discord bot endpoint is failing\". Check DISCORD_PUBLIC_KEY in Vercel matches the Developer Portal.",
    });
  } catch (e) {
    return unknown(d, id, "site", title, `Could not reach the endpoint (${msg(e)}).`);
  }
}

// The Discord hub's size (DECISIONS.md, "One Discord hub", 2026-11-20). Status only, never an
// alert: the Monday report shows members against the 150-by-14-Dec target. Read from the public
// invite endpoint (no key); members per site are the uses per invite in Server Settings > Invites.
export const DISCORD_HUB_INVITE = "cdJEpmuTW2";
export const DISCORD_HUB_TARGET = 150;
export async function discordMembers(d: OpsDeps): Promise<CheckResult> {
  const id = "discord:members";
  const title = "Discord hub members";
  try {
    const r = await retry(d, () => d.fetch(`https://discord.com/api/v10/invites/${DISCORD_HUB_INVITE}?with_counts=true`), 2, 10_000);
    if (!r.ok) return unknown(d, id, "site", title, `Discord answered ${r.status}.`);
    const j = (await r.json()) as { approximate_member_count?: number; approximate_presence_count?: number };
    const n = j.approximate_member_count;
    if (typeof n !== "number") return unknown(d, id, "site", title, "Discord gave no member count.");
    return result(d, {
      id,
      area: "site",
      title,
      severity: "ok",
      summary: `${n} members (${j.approximate_presence_count ?? 0} online); target ${DISCORD_HUB_TARGET} by 14 Dec.`,
    });
  } catch (e) {
    return unknown(d, id, "site", title, `Could not reach Discord (${msg(e)}).`);
  }
}

export async function dexcompareIndex(d: OpsDeps): Promise<CheckResult> {
  const id = "partner:dexcompare";
  const title = "DexCompare store prices (Pokémon)";
  // Only while the Pokémon section is live: switched off (or removed), nothing reads the index.
  try {
    const section = await d.fetch(`${SITE}${POKEMON_PATH}`, { method: "HEAD", headers: { "User-Agent": "RiftCompareOpsMonitor/1.0" } });
    if (section.status === 404) return unknown(d, id, "data", title, "The Pokémon section is off, so nothing reads DexCompare's index.");
  } catch {
    /* the site probe reports an unreachable site; carry on and check DexCompare */
  }
  let body: unknown;
  try {
    const res = await retry(d, async () => {
      const r = await d.fetch("https://dexcompare.io/api/browse/us", { headers: { "User-Agent": "RiftCompareOpsMonitor/1.0" } });
      if (r.status >= 500) throw new Error(`HTTP ${r.status}`);
      return r;
    });
    if (!res.ok) return unknown(d, id, "data", title, `DexCompare answered HTTP ${res.status}.`);
    body = await res.json();
  } catch (e) {
    return unknown(d, id, "data", title, `DexCompare could not be reached (${msg(e)}).`);
  }
  // The shape the section's parser accepts: version 1, the region, and rows whose
  // image is a TCGplayer one (the join key). Kept in step with it by the test.
  const b = (body ?? {}) as { v?: unknown; region?: unknown; rows?: unknown };
  const rows = Array.isArray(b.rows) ? b.rows : [];
  const joinable = rows.filter((r) => Array.isArray(r) && typeof r[4] === "string" && /tcgplayer-cdn\.tcgplayer\.com\/product\/\d+_/.test(r[4])).length;
  if (b.v !== 1 || b.region !== "us" || joinable < 100) {
    return result(d, {
      id,
      area: "data",
      title,
      severity: "warn",
      summary: `DexCompare's index changed: version ${String(b.v)}, ${rows.length} rows, ${joinable} with a TCGplayer image. The Pokémon pages are hiding their store prices.`,
      action: 'Tell Claude: "DexCompare\'s browse index changed format; update the Pokémon section\'s DexCompare parser" and paste this email.',
    });
  }
  return result(d, { id, area: "data", title, severity: "ok", summary: `${rows.length} US products, ${joinable} joinable by TCGplayer id.` });
}

/**
 * The Compare Empire network's feeds (lib/family-network.ts, DECISIONS.md "Sites that grow each other"):
 * every site's family-feed.json on GitHub, read and validated the way the blocks read them. A feed that is
 * missing or older than FEED_MAX_AGE_DAYS silently empties that site's tiles everywhere, so it is a warn
 * (after the rollout week: before 2026-11-06 a site may not have run its first daily job yet).
 */
/** Family sites whose Vercel project is paused (DECISIONS.md, 2026-12-09). Take one out to unpause it. */
export const PAUSED_FAMILY_SITES: readonly string[] = ["wax"];
/**
 * Family sites that are idle and import WEEKLY (WargameCompare, Mondays, owner 2026-11-19): their feed is
 * 4-7 days old for half of every week by design, so this check passes their feed up to 2 × FEED_MAX_AGE_DAYS (8 days) old
 * (13 Dec: the HQ showed WargameCompare stale every Friday to Monday). The tiles still follow the shared rule.
 */
export const WEEKLY_FAMILY_SITES: readonly string[] = ["wargame"];

export async function familyFeedsCheck(d: OpsDeps): Promise<CheckResult> {
  const { FAMILY_SITES, FEED_MAX_AGE_DAYS, fetchFamilyFeeds } = await import("../family-network");
  const id = "data:family-feeds";
  const title = "Sister-site deal feeds";
  const fetcher = async (url: string) => {
    const r = await d.fetch(url, { headers: { "User-Agent": "RiftCompareOpsMonitor/1.0" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  };
  // Paused sites (owner, 2026-12-09) publish no feed any more: not asked for, so the check does not stay amber for them.
  const sites = FAMILY_SITES.filter((s) => !PAUSED_FAMILY_SITES.includes(s.id));
  const now = d.now.getTime();
  const weekly = sites.filter((s) => WEEKLY_FAMILY_SITES.includes(s.id)).map((s) => s.id);
  const ok = await fetchFamilyFeeds(sites.map((s) => s.id), fetcher, now);
  // A weekly site's feed read again as of FEED_MAX_AGE_DAYS ago: the two windows together pass a feed up to
  // twice that old (8 days), and a feed newer than that second "now" was already passed by the first read.
  const late = weekly.filter((id) => !ok.some((f) => f.site === id));
  if (late.length) ok.push(...(await fetchFamilyFeeds(late, fetcher, now - FEED_MAX_AGE_DAYS * 86_400_000)));
  const missing = sites.filter((s) => !ok.some((f) => f.site === s.id)).map((s) => s.name);
  if (!missing.length) return result(d, { id, area: "data", title, severity: "ok", summary: `All ${ok.length} sites published a fresh feed.` });
  const grace = d.now.getTime() < Date.parse("2026-11-06T00:00:00Z");
  return result(d, {
    id,
    area: "data",
    title,
    severity: grace ? "ok" : "warn",
    summary: `${ok.length} of ${sites.length} feeds fresh; missing or stale: ${missing.join(", ")}. Their tiles are hidden on the sister sites.`,
    action: 'Tell Claude: "a sister site\'s family feed is missing or stale; check its daily data job\'s Family feed step" and paste this email.',
  });
}

/**
 * Amazon's Creators API prices on the sealed pages (DECISIONS.md 2026-11-05): ask the live route for the most
 * widely stocked US sealed product and read the status it answers. "no-credentials" is unknown (the Vercel
 * variables are not set yet), "refused" a warn (the store's account has no API access yet, or the limit was hit:
 * the row keeps its search link), "ok" and "none" ok, anything else a warn. Never crit: the row works without a price.
 */
export async function amazonPrices(d: OpsDeps): Promise<CheckResult> {
  const id = "amazon:prices";
  const area: OpsArea = "money";
  const title = "Amazon prices (Creators API)";
  const ua = { headers: { "User-Agent": "RiftCompareOpsMonitor/1.0" } };
  const list = await d.fetch(`${SITE}/api/v1/sealed.json?market=US`, ua);
  if (!list.ok) return unknown(d, id, area, title, `The sealed list answered HTTP ${list.status}; the route was not asked.`);
  const { groups } = (await list.json()) as { groups: { groupKey: string; storeCount: number }[] };
  const top = [...groups].sort((a, b) => b.storeCount - a.storeCount)[0];
  if (!top) return unknown(d, id, area, title, "No US sealed product to ask about.");
  const { sealedSlug } = await import("../sealed-slug");
  const slug = sealedSlug(top.groupKey);
  const r = await d.fetch(`${SITE}/api/amazon/sealed/${slug}?c=US`, ua);
  const st = r.ok ? ((await r.json()) as { status?: string }).status ?? "error" : `HTTP ${r.status}`;
  const action = 'Set AMAZON_CREATORS_AU_CLIENT_ID / _CLIENT_SECRET / _VERSION in Vercel (Production) once Associates Central shows the credential; a 403 means the US store\'s account has no qualifying sales yet. Tell Claude: "the Amazon prices check says <status>".';
  if (st === "off") return result(d, { id, area, title, severity: "ok", summary: "Switched off in lib/amazon-live.ts (AMAZON_LIVE_ON); the rows are search links." });
  if (st === "no-credentials") return unknown(d, id, area, title, "No AMAZON_CREATORS_* variables in Vercel: the Amazon rows are search links.");
  if (st === "ok") return result(d, { id, area, title, severity: "ok", summary: `Amazon US priced /sealed/${slug}.` });
  if (st === "none") return result(d, { id, area, title, severity: "ok", summary: `Amazon US answered for /sealed/${slug}; no listing matched it (the row keeps its search link).` });
  if (st === "refused") return result(d, { id, area, title, severity: "warn", summary: "Amazon refused the request (no API access for this store yet, or the rate limit): the rows keep their search links.", action });
  return result(d, { id, area, title, severity: "warn", summary: `The route answered "${st}" for /sealed/${slug}.`, action });
}

/**
 * Fetch TCG's row on the card page (DECISIONS.md 2026-11-11): read a common Riftbound card's page, which is drawn on the
 * Australian baseline, and look for the Fetch row. No row is unknown (the key is the owner's step, or the card is
 * out of stock at Fetch today), never crit: the card page works without it.
 */
export async function fetchtcgRow(d: OpsDeps): Promise<CheckResult> {
  const id = "fetchtcg:row";
  const area: OpsArea = "money";
  const title = "Fetch TCG row (card pages)";
  const slug = "blazing-scorcher-ogn-001-298";
  // The row is for Australian visitors only and the monitor runs from a US datacentre, so ask for the AU market
  // the way the switcher does (the `country` cookie); without it the row can never appear and the check cries wolf.
  const r = await d.fetch(`${SITE}/card/${slug}`, { headers: { "User-Agent": "RiftCompareOpsMonitor/1.0", Cookie: "country=AU" } });
  if (!r.ok) return unknown(d, id, area, title, `/card/${slug} answered HTTP ${r.status}.`);
  const html = await r.text();
  if (html.includes(">Fetch TCG<")) return result(d, { id, area, title, severity: "ok", summary: `The Fetch TCG row is on /card/${slug}.` });
  return result(d, {
    id, area, title, severity: "warn",
    summary: `/card/${slug} shows no Fetch TCG row: FETCH_TCG_API_KEY is missing in Vercel, the feed was not read at the last build, or Fetch has no stock of it today.`,
    action: 'Check FETCH_TCG_API_KEY in Vercel (Production) and the last build log for "Fetch TCG:". Tell Claude: "the Fetch TCG row check is failing".',
  });
}

/**
 * Awin (DECISIONS.md 2026-11-06): Compare Empire's daily job reads the family's Awin account and publishes the joined
 * programmes in its public data/awin/programmes.json, which every site copies at build to track those stores' links.
 * No token yet is unknown (the owner's step); a list not refreshed for three days is a warn (links keep yesterday's
 * list, so a new approval does not earn yet). Never crit: untracked links still work for the visitor.
 */
export async function awinProgrammes(d: OpsDeps): Promise<CheckResult> {
  const id = "awin:programmes";
  const area: OpsArea = "money";
  const title = "Awin programmes";
  const r = await d.fetch("https://raw.githubusercontent.com/Specifxx/compareempiretake2/HEAD/data/awin/programmes.json", { headers: { "User-Agent": "RiftCompareOpsMonitor/1.0" } });
  if (!r.ok) return unknown(d, id, area, title, `The joined-programmes file answered HTTP ${r.status}.`);
  const f = (await r.json()) as { checkedAt?: string | null; joined?: { name: string }[] };
  const joined = Array.isArray(f.joined) ? f.joined : [];
  if (!f.checkedAt) return unknown(d, id, area, title, "No AWIN_API_TOKEN secret on compareempiretake2 yet: Awin approvals are not turned into tracked links.");
  const age = hoursSince(new Date(f.checkedAt), d.now);
  const names = joined.map((p) => p.name).slice(0, 12).join(", ");
  if (age > 72) {
    return result(d, {
      id,
      area,
      title,
      severity: "warn",
      summary: `The Awin list was last read ${humanAge(age)} ago; new approvals do not earn until it refreshes.`,
      action: 'Tell Claude: "the Awin programmes check is stale; look at the Awin programmes step of Compare Empire\'s Refresh prices run".',
    });
  }
  return result(d, { id, area, title, severity: "ok", summary: joined.length ? `${joined.length} Awin stores accepted us and earn on every site: ${names}${joined.length > 12 ? "…" : ""}.` : "Awin read today: no programme has accepted us yet." });
}

// ── Money ───────────────────────────────────────────────────────────────────

/**
 * Store thumbs up and down (DECISIONS.md 2026-11-06): every site's price rows read the one public tally at
 * /api/store-votes. A tally that does not answer JSON is a warn (the thumbs still draw, without counts or
 * "Trusted", and votes may not save). Never crit: prices and links work without it.
 */
export async function storeVotes(d: OpsDeps): Promise<CheckResult> {
  const id = "site:store-votes";
  const area: OpsArea = "site";
  const title = "Store thumbs up / down (every site)";
  const r = await d.fetch(`${SITE}/api/store-votes`, { headers: { "User-Agent": "RiftCompareOpsMonitor/1.0" } });
  const action = 'Open riftcompare.com/api/store-votes; tell Claude: "the store thumbs tally is down".';
  if (!r.ok) return result(d, { id, area, title, severity: "warn", summary: `The tally answered HTTP ${r.status}.`, action });
  const j = (await r.json().catch(() => null)) as { stores?: Record<string, [number, number]> } | null;
  if (!j || typeof j.stores !== "object" || j.stores === null) return result(d, { id, area, title, severity: "warn", summary: "The tally did not answer JSON.", action });
  const stores = Object.keys(j.stores).length;
  const votes = Object.values(j.stores).reduce((n, [u, dn]) => n + u + dn, 0);
  return result(d, { id, area, title, severity: "ok", summary: `${votes} vote${votes === 1 ? "" : "s"} on ${stores} store${stores === 1 ? "" : "s"}.` });
}

/**
 * Community pull rates (DECISIONS.md 2026-11-26, lib/pull-rates.ts): /pull-rates reads the one tally that
 * /api/pulls/rates serves. Not answering JSON is a warn (the pages show Riot's odds only and logs may not
 * save). Never crit: no price, link or buy depends on it. The summary carries the totals for the Monday read.
 */
export async function pullRates(d: OpsDeps): Promise<CheckResult> {
  const id = "site:pull-rates";
  const area: OpsArea = "site";
  const title = "Community pull rates";
  const r = await d.fetch(`${SITE}/api/pulls/rates`, { headers: { "User-Agent": "RiftCompareOpsMonitor/1.0" } });
  const action = 'Open riftcompare.com/api/pulls/rates; tell Claude: "the community pull rates tally is down".';
  if (!r.ok) return result(d, { id, area, title, severity: "warn", summary: `The tally answered HTTP ${r.status}.`, action });
  const j = (await r.json().catch(() => null)) as { sets?: Record<string, { packs: number; logs: number; members: number; published: boolean }> } | null;
  if (!j || typeof j.sets !== "object" || j.sets === null) return result(d, { id, area, title, severity: "warn", summary: "The tally did not answer JSON.", action });
  const sets = Object.values(j.sets);
  const packs = sets.reduce((n, s) => n + (s.packs ?? 0), 0);
  const logs = sets.reduce((n, s) => n + (s.logs ?? 0), 0);
  const live = sets.filter((s) => s.published).length;
  return result(d, { id, area, title, severity: "ok", summary: `${logs} log${logs === 1 ? "" : "s"}, ${packs} pack${packs === 1 ? "" : "s"}; ${live} set${live === 1 ? "" : "s"} published.` });
}

export async function stripeChecks(d: OpsDeps): Promise<CheckResult[]> {
  const key = d.env.STRIPE_SECRET_KEY;
  const authTitle = "Stripe connection";
  const hookTitle = "Stripe webhook";
  if (!key) {
    return [
      unknown(d, "stripe:api", "money", authTitle, "Stripe key is not available to this check."),
      unknown(d, "stripe:webhook", "money", hookTitle, "Skipped: no Stripe key."),
    ];
  }
  const auth = { Authorization: `Bearer ${key}` };
  const out: CheckResult[] = [];
  try {
    const r = await retry(d, () => d.fetch("https://api.stripe.com/v1/balance", { headers: auth }), 2, 5_000);
    if (r.status === 401) {
      out.push(
        result(d, {
          id: "stripe:api",
          area: "money",
          title: authTitle,
          severity: "crit",
          summary: "Stripe rejected the secret key. Nobody can subscribe.",
          action: "The key was rolled or revoked. Update STRIPE_SECRET_KEY in Vercel and GitHub secrets, or tell Claude: \"Stripe is rejecting our key\".",
        }),
      );
    } else if (r.ok) {
      out.push(result(d, { id: "stripe:api", area: "money", title: authTitle, severity: "ok", summary: "Stripe accepts the key." }));
    } else {
      out.push(unknown(d, "stripe:api", "money", authTitle, `Stripe answered ${r.status}.`));
    }
  } catch (e) {
    out.push(unknown(d, "stripe:api", "money", authTitle, `Could not reach Stripe (${msg(e)}).`));
    out.push(unknown(d, "stripe:webhook", "money", hookTitle, "Skipped."));
    return out;
  }

  try {
    const eps = await d.fetch("https://api.stripe.com/v1/webhook_endpoints?limit=20", { headers: auth });
    if (!eps.ok) {
      out.push(unknown(d, "stripe:webhook", "money", hookTitle, `Stripe answered ${eps.status}.`));
      return out;
    }
    const j = (await eps.json()) as { data?: { status?: string; url?: string }[] };
    const live = (j.data ?? []).filter((e) => e.status === "enabled" && /riftcompare\.com/.test(e.url ?? ""));
    if (!live.length) {
      out.push(
        result(d, {
          id: "stripe:webhook",
          area: "money",
          title: hookTitle,
          severity: "crit",
          summary: "No enabled Stripe webhook points at the site, so a paid subscription would never unlock Premium.",
          action: "In Stripe → Developers → Webhooks, re-enable the riftcompare.com endpoint, or tell Claude: \"the Stripe webhook is missing\".",
        }),
      );
      return out;
    }
    const since = Math.floor((d.now.getTime() - 24 * 3_600_000) / 1000);
    const ev = await d.fetch(`https://api.stripe.com/v1/events?delivery_success=false&limit=20&created[gte]=${since}`, { headers: auth });
    const failed = ev.ok ? (((await ev.json()) as { data?: unknown[] }).data ?? []).length : null;
    const dead = failed != null && failed >= 3 ? await deadOtherEndpoints(d, j.data ?? []) : [];
    if (failed == null) {
      out.push(result(d, { id: "stripe:webhook", area: "money", title: hookTitle, severity: "ok", summary: "A webhook is enabled (delivery history unavailable)." }));
    } else if (dead.length) {
      // `delivery_success=false` counts an event that missed ANY endpoint on the
      // account, and this account has also carried endpoints for sister sites
      // that later dropped payments (2026-10-27: gundamcompare.com and
      // lorcanacompare.com, both 404s). When every other endpoint is dead, the
      // failures are theirs, not Premium's: say so, and name what to switch off.
      out.push(
        result(d, {
          id: "stripe:webhook",
          area: "money",
          title: hookTitle,
          severity: "warn",
          summary: `${failed} Stripe events failed to reach endpoints that no longer exist (${dead.join(", ")}). RiftCompare's own webhook answers normally, so Premium is not affected.`,
          action: `In Stripe → Developers → Webhooks, disable ${dead.length === 1 ? "that endpoint" : "those endpoints"}. Or tell Claude: "Stripe webhooks are failing".`,
        }),
      );
    } else {
      const sev: Severity = failed >= 10 ? "crit" : failed >= 3 ? "warn" : "ok";
      out.push(
        result(d, {
          id: "stripe:webhook",
          area: "money",
          title: hookTitle,
          severity: sev,
          summary: failed ? `${failed} Stripe event${failed === 1 ? "" : "s"} failed to reach the site in the last day.` : "Webhook enabled; every event in the last day was delivered.",
          action: sev === "ok" ? undefined : "Payments may not be unlocking Premium. Tell Claude: \"Stripe webhooks are failing\".",
        }),
      );
    }
  } catch (e) {
    out.push(unknown(d, "stripe:webhook", "money", hookTitle, `Could not read it (${msg(e)}).`));
  }
  return out;
}

const PREMIUM_HOOK = /^https:\/\/(www\.)?riftcompare\.com\/api\/marketplace\/stripe\/webhook$/;

/** The enabled endpoints other than Premium's, when EVERY one of them is gone (a
 * 404 or 410 to an unsigned POST) and Premium's own answers like a live route
 * (400, missing signature). Empty otherwise, including when one can't be probed. */
async function deadOtherEndpoints(d: OpsDeps, eps: { status?: string; url?: string }[]): Promise<string[]> {
  const enabled = eps.filter((e) => e.status === "enabled" && e.url);
  const own = enabled.filter((e) => PREMIUM_HOOK.test(e.url!));
  const others = enabled.filter((e) => !PREMIUM_HOOK.test(e.url!));
  if (!own.length || !others.length) return [];
  const post = (url: string) =>
    d.fetch(url, { method: "POST", body: "{}", headers: { "content-type": "application/json" }, redirect: "manual" }).then((r) => r.status, () => 0);
  if ((await post(own[0]!.url!)) !== 400) return [];
  const codes = await Promise.all(others.map((e) => post(e.url!)));
  if (!codes.every((c) => c === 404 || c === 410)) return [];
  return others.map((e) => e.url!.replace(/^https:\/\//, ""));
}

// A new Riftbound set on TCGplayer that SETS does not know (lib/sealed-import.ts,
// recordUnknownSets). Until it is added, its pre-orders are filed under no set
// and it has no /preorders/<slug> page; RED, so the owner is emailed the day it
// appears. Clears on the first import after the set is in SETS.
export async function newSetDetected(d: OpsDeps): Promise<CheckResult> {
  const id = "data:new-set";
  const title = "New Riftbound set on TCGplayer";
  if (!d.db?.unknownSets) return unknown(d, id, "data", title, "No database connection from here.");
  try {
    const row = await d.db.unknownSets();
    if (!row) return unknown(d, id, "data", title, "The sealed import has not recorded TCGplayer's set list yet.");
    const checked = row.checkedAt ? ` (TCGplayer read ${humanAge(hoursSince(row.checkedAt, d.now))} ago)` : "";
    if (!row.sets.length) {
      return result(d, { id, area: "data", title, severity: "ok", summary: `Every Riftbound set TCGplayer lists is in SETS${checked}.` });
    }
    const names = row.sets.map((s) => `"${s.setName}" (e.g. ${s.sample})`).join("; ");
    return result(d, {
      id,
      area: "data",
      title,
      severity: "crit",
      summary: `TCGplayer lists ${row.sets.length} Riftbound set${row.sets.length === 1 ? "" : "s"} this site does not know: ${names}${checked}.`,
      action: `Tell Claude: "add the Riftbound set ${row.sets[0].setName}" (docs/SET-LAUNCH-RUNBOOK.md: SETS, the set mappers and the calendar row). Its pre-order page appears on the next release.`,
    });
  } catch (e) {
    return unknown(d, id, "data", title, `Could not read it (${msg(e)}).`);
  }
}

// A store that paid for the Stores plan gets nothing until the owner links it
// to a tracked store at /admin/store-partners (that is what emails the report
// link). The webhook emails the owner at purchase; this is the reminder when
// that email was missed. Whether STRIPE_STORE_PRICE_ID is still set while plans
// exist is the site's own "Site settings" check (lib/ops/self-report.ts), since
// that variable lives in Vercel, not here.
/**
 * One-off Premium passes (lib/premium-pass.ts): how many Day, Week and Month Passes have sold, and the Founder Lifetime test's
 * hard 100-seat limit.
 * Ok with the tallies; warn when every seat is taken (the offer stops by itself; the owner may want to know). Never crit.
 */
export async function premiumPasses(d: OpsDeps): Promise<CheckResult> {
  const id = "money:premium-passes";
  const title = "Premium passes (Day, Week, Month) and Founder Lifetime";
  if (!d.db?.premiumPasses) return unknown(d, id, "money", title, "No database connection from here.");
  try {
    const { founderSeats, daySold, weekSold, monthSold } = await d.db.premiumPasses();
    const summary = `Passes sold: ${daySold} Day, ${weekSold} Week, ${monthSold} Month; ${founderSeats} of 100 Founder places taken.`;
    if (founderSeats >= 100) return result(d, { id, area: "money", title, severity: "warn", summary: `${summary} Founder is sold out and no longer offered.`, action: "Nothing to do unless you want more Founder places; tell Claude if so." });
    return result(d, { id, area: "money", title, severity: "ok", summary });
  } catch (e) {
    return unknown(d, id, "money", title, `Could not read it (${msg(e)}).`);
  }
}

/**
 * Premium deal alerts (lib/deal-alerts-run.ts, 2026-12-16): the daily run after each price import stamps a Counter.
 * Ok with the count; warn when members have alerts and the run has not stamped for 36 hours. Never crit.
 */
export async function dealAlerts(d: OpsDeps): Promise<CheckResult> {
  const id = "money:deal-alerts";
  const title = "Premium deal alerts";
  if (!d.db?.dealAlerts) return unknown(d, id, "money", title, "No database connection from here.");
  try {
    const { active, lastRun } = await d.db.dealAlerts();
    const summary = `${active} active deal alert${active === 1 ? "" : "s"}; last run ${lastRun ? lastRun.toISOString().slice(0, 16).replace("T", " ") + " UTC" : "never"}.`;
    const stale = !lastRun || d.now.getTime() - lastRun.getTime() > 36 * 3600_000;
    if (active > 0 && stale) return result(d, { id, area: "money", title, severity: "warn", summary: `${summary} The daily run has not run for 36 hours.`, action: "Check the Refresh prices workflow's deal-alerts step; tell Claude if it keeps failing." });
    return result(d, { id, area: "money", title, severity: "ok", summary });
  } catch (e) {
    return unknown(d, id, "money", title, `Could not read it (${msg(e)}).`);
  }
}

/**
 * Partner programme (lib/partners, 2026-12-17): partners and their counted visits and shoppers this week.
 * Warn when a payout request has waited more than 10 days (the terms say payment normally within 7). Never crit.
 */
export async function partnerProgramme(d: OpsDeps): Promise<CheckResult> {
  const id = "money:partners";
  const title = "Partner programme (guide writers and creators)";
  if (!d.db?.partners) return unknown(d, id, "money", title, "No database connection from here.");
  try {
    const { active, visits7d, shoppers7d, openPayouts } = await d.db.partners();
    const summary = `${active} active partner${active === 1 ? "" : "s"}; last 7 days ${visits7d} visit${visits7d === 1 ? "" : "s"} and ${shoppers7d} shopper${shoppers7d === 1 ? "" : "s"} from their links.`;
    const late = openPayouts.filter((p) => d.now.getTime() - p.requestedAt.getTime() > 10 * 86400_000);
    if (late.length) {
      const list = late.slice(0, 5).map((p) => `${p.code} A$${(p.amountCents / 100).toFixed(2)}`).join(", ");
      return result(d, { id, area: "money", title, severity: "warn", summary: `${summary} Payout requests waiting over 10 days: ${list}.`, action: "Pay them by PayPal or Wise, then mark each paid with its reference on /admin/partners. Or tell Claude: 'a partner payout is waiting'." });
    }
    if (openPayouts.length) return result(d, { id, area: "money", title, severity: "ok", summary: `${summary} ${openPayouts.length} payout request${openPayouts.length === 1 ? "" : "s"} waiting (under 10 days).` });
    return result(d, { id, area: "money", title, severity: "ok", summary });
  } catch (e) {
    return unknown(d, id, "money", title, `Could not read it (${msg(e)}).`);
  }
}

export async function storePlansUnlinked(d: OpsDeps): Promise<CheckResult> {
  const id = "stores:unlinked";
  const title = "Stores plan: stores waiting for their report";
  if (!d.db?.storePlans) return unknown(d, id, "money", title, "No database connection from here.");
  try {
    const { total, unlinked } = await d.db.storePlans();
    const late = unlinked.filter((u) => unlinkedTooLong({ ...u, partnerId: null }, d.now));
    if (!late.length) {
      return result(d, {
        id,
        area: "money",
        title,
        severity: "ok",
        summary: total ? `${total} Stores plan${total === 1 ? "" : "s"}; none waiting more than ${STORE_PLAN_LINK_SLA_HOURS / 24} days for a report.` : "No Stores plans yet.",
      });
    }
    const names = late.slice(0, 5).map((u) => u.storeName).join(", ");
    return result(d, {
      id,
      area: "money",
      title,
      severity: "warn",
      summary: `A store paid for the Stores plan and has no report yet: ${late.length} waiting more than ${STORE_PLAN_LINK_SLA_HOURS / 24} days (${names}).`,
      action: "Open /admin/store-partners, pick the tracked store for each plan under \"Stores plans waiting to be linked\" and link it — that emails them their report. Or tell Claude: \"a Stores plan is waiting to be linked\".",
    });
  } catch (e) {
    return unknown(d, id, "money", title, `Could not read it (${msg(e)}).`);
  }
}

// The daily check-in and the free day of Premium it earns (lib/loyalty.ts, 2026-12-30). Every site's bar reads one service, so a day
// with no check-in anywhere means the service or the bar broke, not that nobody came.
export async function memberCheckins(d: OpsDeps): Promise<CheckResult> {
  const id = "loyalty:checkins";
  const title = "Member check-ins";
  if (!d.db?.loyalty) return unknown(d, id, "site", title, "No database to read it from.");
  try {
    const l = await d.db.loyalty();
    const h = hoursSince(l.newest, d.now);
    const sev = ageSeverity(h, 30, 54);
    return result(d, {
      id,
      area: "site",
      title,
      severity: sev,
      summary: h == null ? "No check-in yet." : `Last one ${humanAge(h)} ago. This week: ${l.checkins7d} by ${l.members7d} members, ${l.claims7d} free Premium days claimed.`,
      action: sev === "ok" ? undefined : "Nobody has checked in on any site for over a day, so the check-in or /api/loyalty is probably broken. Tell Claude: \"the daily check-in has stopped\".",
    });
  } catch (e) {
    return unknown(d, id, "site", title, `Could not read it (${msg(e)}).`);
  }
}

// Store partner codes hide themselves CODE_RECHECK_DAYS after their last check
// at the store's checkout (lib/store-partner-deals.ts). Warn a week ahead, so a
// partner's code is re-tested before it silently drops off its rows.
export function storeCodesRecheck(d: OpsDeps): CheckResult {
  const id = "stores:codes";
  const title = "Store partner codes";
  const due = codesNeedingRecheck(d.now, 7);
  const live = STORE_PARTNER_DEALS.filter((x) => x.code).length;
  if (!due.length) {
    return result(d, {
      id,
      area: "money",
      title,
      severity: "ok",
      summary: live ? `${live} partner code${live === 1 ? "" : "s"}; none due for a re-check this week.` : "No store partner codes yet.",
    });
  }
  return result(d, {
    id,
    area: "money",
    title,
    severity: "warn",
    summary: `${due.length} partner code${due.length === 1 ? "" : "s"} stop showing soon unless re-checked: ${due.map((x) => `${x.name} (${x.hidesOn})`).join(", ")}.`,
    action: "Test each code at the store's checkout, then set its `checked` date in src/lib/store-partner-deals.ts. Or tell Claude: \"re-check the store partner codes\".",
  });
}

// ── Email and configuration, as the website itself sees them ────────────────
// The mail keys live in Vercel, not in GitHub, so this asks the site (GET
// /api/cron/ops-notify) what IT can see. The reply names variables, never values.
export interface SiteSelfReport {
  ok: boolean;
  resend: { configured: boolean; valid: boolean | null; detail?: string };
  brevo: { configured: boolean; valid: boolean | null; detail?: string };
  missingEnv: string[];
  /** The earnings dashboard's sources (/admin/earnings): status only, never a value. Absent on an older site. */
  earnings?: { key: string; status: "ok" | "not-configured" | "error"; detail?: string }[];
  /** A/B tests whose variant the cut rule says to switch off now (lib/earnings/experiments.ts): ids and percentages. Absent on an older site. */
  abCuts?: string[];
  /** Visit signals that stopped arriving (lib/analytics/signals.ts signalProblems). Absent on an older site. */
  signals?: string[];
  /** Our sites' domains that run out within 45 days and will not renew by themselves (lib/earnings/subscriptions.ts). Absent on an older site. */
  domains?: { name: string; daysLeft: number }[];
  /** Vercel Web Analytics API budget (lib/analytics/vercel-budget.ts): this hour's queries and the last 429. Absent on an older site. */
  analytics?: { used: number; budget: number; blockedUntil: string | null; last429At: string | null };
}

/** A 429 in the last six hours is RED (the dashboards go blank); this hour past 80% of the budget is a warning. Pure, for the tests. */
export function analyticsBudgetSeverity(a: NonNullable<SiteSelfReport["analytics"]>, now: number): { severity: "ok" | "warn" | "crit"; summary: string } {
  const recent429 = a.last429At && now - Date.parse(a.last429At) < 6 * 3600_000;
  if (a.blockedUntil || recent429) {
    return { severity: "crit", summary: `Vercel answered 429 (rate limited) at ${a.last429At?.slice(11, 16) ?? "?"} UTC${a.blockedUntil ? `; analytics reads paused until ${a.blockedUntil.slice(11, 16)} UTC` : ""}. ${a.used}/${a.budget} queries this hour.` };
  }
  if (a.used > a.budget * 0.8) return { severity: "warn", summary: `${a.used} of ${a.budget} Web Analytics queries used this hour.` };
  return { severity: "ok", summary: `${a.used} of ${a.budget} Web Analytics queries used this hour; no 429 in six hours.` };
}

export async function siteSelfChecks(d: OpsDeps): Promise<CheckResult[]> {
  const secret = d.env.CRON_SECRET;
  const mk = (id: string, title: string, why: string) => unknown(d, id, "email", title, why);
  if (!secret) {
    return [
      mk("email:resend", "Email (Resend)", "CRON_SECRET is not available to this check."),
      mk("email:brevo", "Bulk email (Brevo)", "Skipped."),
      unknown(d, "site:config", "site", "Site settings", "Skipped."),
    ];
  }
  let rep: SiteSelfReport | null = null;
  let why = "";
  try {
    const r = await retry(d, () => d.fetch(`${SITE}/api/cron/ops-notify`, { headers: { Authorization: `Bearer ${secret}` } }), 2, 10_000);
    if (r.status === 404) why = "The site has not been updated with the health endpoint yet (it arrives with the next release).";
    else if (r.status === 401) why = "The site rejected CRON_SECRET: the secret in GitHub does not match Vercel.";
    else if (!r.ok) why = `The site answered ${r.status}.`;
    else rep = (await r.json()) as SiteSelfReport;
  } catch (e) {
    why = `Could not reach the site (${msg(e)}).`;
  }
  if (!rep) {
    return [mk("email:resend", "Email (Resend)", why), mk("email:brevo", "Bulk email (Brevo)", why), unknown(d, "site:config", "site", "Site settings", why)];
  }

  const out: CheckResult[] = [];
  const resend = rep.resend;
  out.push(
    result(d, {
      id: "email:resend",
      area: "email",
      title: "Email (Resend)",
      severity: !resend.configured || resend.valid === false ? "crit" : "ok",
      summary: !resend.configured ? "No Resend key is set on the site: sign-in, verification and price-alert emails are not sending." : resend.valid === false ? `Resend rejected the key (${resend.detail ?? "invalid"}).` : "Resend accepts the key.",
      action: !resend.configured || resend.valid === false ? "Create a new key at resend.com/api-keys and update RESEND_API_KEY in Vercel, or tell Claude: \"emails have stopped sending\"." : undefined,
    }),
  );
  const brevo = rep.brevo;
  out.push(
    result(d, {
      id: "email:brevo",
      area: "email",
      title: "Bulk email (Brevo)",
      severity: !brevo.configured ? "unknown" : brevo.valid === false ? "warn" : "ok",
      summary: !brevo.configured ? "Not set up (only needed for the admin promo emails)." : brevo.valid === false ? `Brevo rejected the key (${brevo.detail ?? "invalid"}).` : "Brevo accepts the key.",
      action: brevo.valid === false ? "Update BREVO_API_KEY in Vercel; the admin promo emails will not send until then." : undefined,
    }),
  );
  out.push(
    result(d, {
      id: "site:config",
      area: "site",
      title: "Site settings",
      severity: rep.missingEnv.length ? "crit" : "ok",
      summary: rep.missingEnv.length ? `Missing on the site: ${rep.missingEnv.join(", ")}.` : "Every required setting is present.",
      action: rep.missingEnv.length ? `Add ${rep.missingEnv.join(", ")} to Vercel → Settings → Environment Variables (Production), then redeploy. Or tell Claude what is missing.` : undefined,
    }),
  );
  if (rep.analytics) {
    const a = analyticsBudgetSeverity(rep.analytics, Date.now());
    out.push(
      result(d, {
        id: "analytics:vercel-budget",
        area: "site",
        title: "Vercel analytics API budget",
        severity: a.severity,
        summary: a.summary,
        action:
          a.severity === "crit"
            ? "Something read Vercel Web Analytics past its hourly limit. Look for a workflow or reader calling Vercel's Web Analytics API outside lib/analytics/vercel.ts (a branch read-only script, say) and stop it; the dashboards show their stored copies meanwhile. Or tell Claude: \"analytics is rate limited again\"."
            : undefined,
      }),
    );
  }
  // The earnings dashboard's reporting APIs (2026-10-24): a source that is set up
  // but failing is a warning; one not set up yet is only noted.
  if (rep.earnings) {
    const broken = rep.earnings.filter((e) => e.status === "error");
    const off = rep.earnings.filter((e) => e.status === "not-configured").map((e) => e.key);
    out.push(
      result(d, {
        id: "earnings:sources",
        area: "site",
        title: "Earnings dashboard sources",
        severity: broken.length ? "warn" : "ok",
        summary: broken.length
          ? `Failing: ${broken.map((e) => `${e.key} (${e.detail ?? "error"})`).join("; ")}.`
          : `All connected sources answer.${off.length ? ` Not set up: ${off.join(", ")}.` : ""}`,
        action: broken.length ? "Open /admin/earnings to see the error, and check that source's API keys in Vercel. Or tell Claude: \"the earnings dashboard has an error\"." : undefined,
      }),
    );
  }
  // A site's domain about to lapse (2027-01-02): nearly all have auto-renew off, and a lapsed domain takes the site down.
  if (rep.domains) {
    const soon = rep.domains;
    out.push(
      result(d, {
        id: "site:domains",
        area: "site",
        title: "Domains running out",
        severity: soon.some((x) => x.daysLeft <= 14) ? "crit" : soon.length ? "warn" : "ok",
        summary: soon.length ? `${soon.map((x) => `${x.name} in ${x.daysLeft} day${x.daysLeft === 1 ? "" : "s"}`).join(", ")}; auto-renew is off.` : "No site's domain runs out in the next 45 days without renewing.",
        action: soon.length ? "The owner renews it in Vercel, Domains, or turns auto-renew on there. It costs money, so ask him first." : undefined,
      }),
    );
  }
  // The visit signals behind the weekly "what the data says, what we change" list (2026-12-22): a warning, never an email.
  if (rep.signals) {
    const bad = rep.signals;
    out.push(
      result(d, {
        id: "analytics:signals",
        area: "site",
        title: "Visit signals (steps, speed, failed searches)",
        severity: bad.length ? "warn" : "ok",
        summary: bad.length ? `${bad.join("; ")}.` : "Every site that should send them does.",
        action: bad.length ? 'Check <VisitSignals> is still in that site\'s layout and that its last release went out. Or tell Claude: "the visit signals stopped".' : undefined,
      }),
    );
  }
  // The A/B programme's cut rule (owner, 2026-12-20: "if they're significantly underperforming, we need to cut them early"):
  // red while any running test's variant is losing a money metric, so the owner hears of it within three hours of the read.
  if (rep.abCuts) {
    const cuts = rep.abCuts;
    out.push(
      result(d, {
        id: "ab:cuts",
        area: "money",
        title: "A/B tests: losing arms to cut",
        severity: cuts.length ? "crit" : "ok",
        summary: cuts.length ? cuts.join(" | ") : "No running test has a variant significantly losing paid or buy clicks.",
        action: cuts.length ? "Switch the losing arm off today so everyone gets the control (end the test in that site's lib/xp.ts or its test file, and its `to` in lib/earnings/experiments.ts). Or tell Claude: \"cut the losing A/B arm\"." : undefined,
      }),
    );
  }
  return out;
}

// ── Inbox ───────────────────────────────────────────────────────────────────

export async function inboxWaiting(d: OpsDeps): Promise<CheckResult> {
  const id = "inbox:waiting";
  const title = "Inbox";
  if (!d.db) return unknown(d, id, "inbox", title, "No database connection from here.");
  try {
    const i = await d.db.inbox();
    if (!i.total) return result(d, { id, area: "inbox", title, severity: "ok", summary: "Nothing waiting." });
    const bits = [
      i.contact && `${i.contact} contact`,
      i.priceReports && `${i.priceReports} wrong-price`,
      i.storeSuggestions && `${i.storeSuggestions} store suggestion${i.storeSuggestions === 1 ? "" : "s"}`,
      i.support && `${i.support} support`,
    ].filter(Boolean);
    const oldestH = i.oldestAt ? hoursSince(new Date(i.oldestAt), d.now) : 0;
    const sev = ageSeverity(oldestH, 48, 24 * 7);
    return result(d, {
      id,
      area: "inbox",
      title,
      severity: sev,
      summary: `${i.total} waiting (${bits.join(", ")}); the oldest is ${humanAge(oldestH)} old.`,
      action: sev === "ok" ? undefined : "Open the Inbox in the admin, or tell Claude: \"work through the inbox\" and it will read, fix and close what it can.",
    });
  } catch (e) {
    return unknown(d, id, "inbox", title, `Could not read it (${msg(e)}).`);
  }
}

// ── Run everything ──────────────────────────────────────────────────────────

/** A check that throws is `unknown`, never a crash and never a false alarm. */
async function guarded(d: OpsDeps, id: string, area: OpsArea, title: string, fn: () => Promise<CheckResult | CheckResult[]>): Promise<CheckResult[]> {
  try {
    const r = await fn();
    return Array.isArray(r) ? r : [r];
  } catch (e) {
    return [unknown(d, id, area, title, `The check itself failed (${msg(e)}).`)];
  }
}

/**
 * The live Vercel firewall against the settings we decided on (./firewall.ts; DECISIONS.md 2026-12-22): a job undid the owner's
 * setting on 21 Dec and nobody was told. A stricter live setting is red, because it turns away eBay's notices, link previews and
 * AI helpers; a looser one, or a retired rule that is back, only costs a little money and is amber.
 */
export async function firewallSettings(d: OpsDeps): Promise<CheckResult> {
  const id = "site:firewall";
  const area: OpsArea = "site";
  const title = "Firewall settings (Dex, MTG, TCG Prices)";
  const token = d.env.VERCEL_API_TOKEN;
  if (!token) return unknown(d, id, area, title, "This job has no Vercel key, so the live settings were not read.");
  const stricter: string[] = [];
  const other: string[] = [];
  for (const w of FIREWALL_WANTED) {
    const { live } = await retry(d, () => readFirewall({ token, team: d.env.VERCEL_TEAM_ID, fetch: d.fetch }, w.project));
    const f = firewallDrift(w, live);
    if (f.stricter) stricter.push(`${w.site}: Bot Protection is on "${f.live}", we decided "${w.botProtection}"; it turns away ${w.stricterStops}`);
    if (f.looser) other.push(`${w.site}: Bot Protection is on "${f.live}", we decided "${w.botProtection}"`);
    for (const r of f.retired) other.push(`${w.site}: the rule "${r.name}", taken away on 21 Dec, is back`);
  }
  const problems = [...stricter, ...other];
  if (!problems.length) return result(d, { id, area, title, severity: "ok", summary: `Bot Protection is as decided on ${FIREWALL_WANTED.map((w) => `${w.site} ("${w.botProtection}")`).join(", ")}.` });
  return result(d, {
    id,
    area,
    title,
    severity: stricter.length ? "crit" : "warn",
    summary: `${problems.join(". ")}.`,
    action: 'Tell Claude: "the firewall settings check is flagged". It finds what changed them and runs the Firewall settings job, which puts back what src/lib/ops/firewall.ts says. If you changed it on purpose, say so and that file is changed instead.',
  });
}

/**
 * Can every site save a visitor's report (./report-forms.ts; DECISIONS.md 2026-12-28)? Red names each site whose Vercel project has no
 * reports token: its wrong-price and feedback forms answer 503. A project that cannot be read is amber, never a false red.
 */
export async function reportFormsCheck(d: OpsDeps): Promise<CheckResult> {
  const id = "site:report-forms";
  const area: OpsArea = "site";
  const title = "Report forms can save (every site)";
  const token = d.env.VERCEL_API_TOKEN;
  if (!token) return unknown(d, id, area, title, "This job has no Vercel key, so the sites' settings were not read.");
  const vercel = async <T,>(path: string): Promise<T> => {
    const url = new URL(`https://api.vercel.com${path}`);
    if (d.env.VERCEL_TEAM_ID) url.searchParams.set("teamId", d.env.VERCEL_TEAM_ID);
    return retry(d, async () => {
      const r = await d.fetch(url.toString(), { method: "GET", headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) throw new Error(`Vercel answered HTTP ${r.status} on ${path.split("?")[0]}`);
      return (await r.json()) as T;
    });
  };
  // The team's shared variable, and the projects it is linked to. A project's own list never shows a shared one.
  const shared = await vercel<{ data?: SharedEnv[] }>("/v1/env?limit=100");
  if (!Array.isArray(shared.data)) return unknown(d, id, area, title, "Vercel's list of shared variables could not be read.");
  const linked = reportsTokenProjects(shared.data);
  const missing: string[] = [];
  const unread: string[] = [];
  const sites = Object.values(REPORT_FORM_PROJECTS);
  await Promise.all(
    sites.map(async ({ site, project }) => {
      try {
        const { id: projectId } = await vercel<{ id: string }>(`/v9/projects/${project}`);
        if (linked.has(projectId)) return;
        const own = await vercel<{ envs?: ProjectEnv[] }>(`/v9/projects/${project}/env`);
        if (!Array.isArray(own.envs)) unread.push(site);
        else if (!hasReportsToken(own.envs)) missing.push(site);
      } catch {
        unread.push(site);
      }
    }),
  );
  missing.sort();
  unread.sort();
  if (!missing.length && !unread.length) return result(d, { id, area, title, severity: "ok", summary: `All ${sites.length} sites hold the key their report and feedback forms save with.` });
  const said = [
    missing.length ? `Wrong-price reports and feedback cannot be saved on ${missing.join(", ")}: no ${REPORTS_TOKEN_KEY} in Vercel` : null,
    unread.length ? `Not read: ${unread.join(", ")}` : null,
  ].filter(Boolean);
  return result(d, {
    id,
    area,
    title,
    severity: missing.length ? "crit" : "warn",
    summary: `${said.join(". ")}.`,
    action: 'Tell Claude: "the report forms check is flagged". It links the team\'s shared key to the site\'s Vercel project with a one-off job; the form works from that site\'s next release.',
  });
}

/**
 * Can AI assistants open our pages (DECISIONS.md 2026-12-22 "How often AI assistants open our pages")? ai-reads.yml counts, once a
 * day, what each assistant and search engine asked every site for and what our own firewall refused. Red when a site turns away most of
 * what ChatGPT, Claude, Perplexity, Google or Bing asks for: people stop finding us there. A counter that has stopped is only amber, so
 * ai-reads.yml is not in JOBS, which would mail the owner about it.
 */
export async function aiReadersCheck(d: OpsDeps): Promise<CheckResult> {
  const id = "site:ai-readers";
  const area: OpsArea = "site";
  const title = "AI assistants can open our pages";
  const r = await d.fetch(AI_READS_RAW_URL, { headers: { "User-Agent": "RiftCompareOpsMonitor/1.0" } });
  if (!r.ok) return unknown(d, id, area, title, `The daily count answered HTTP ${r.status} (the job has not run yet).`);
  const days = parseAiReads(await r.json());
  const verdict = judgeReads(days, d.now);
  if (!verdict) return unknown(d, id, area, title, "The daily count is empty.");
  if (verdict.severity !== "ok") {
    return result(d, {
      id,
      area,
      title,
      severity: verdict.severity,
      summary: `${verdict.problems.join(". ")}.`,
      action: 'Tell Claude: "the AI assistants check is flagged". It finds the firewall rule that turned them away, or why the daily count stopped (ai-reads.yml).',
    });
  }
  const last = days[days.length - 1]!;
  const opened = Object.values(last.sites).reduce((a, bots) => a + (bots["chatgpt-user"]?.[0] ?? 0), 0);
  return result(d, { id, area, title, severity: "ok", summary: `None that matters was turned away in the day to ${last.to.slice(0, 10)}. ChatGPT opened ${opened.toLocaleString("en-US")} pages for people asking.` });
}

/**
 * The daily list of shops nobody can order from (DECISIONS.md 2026-12-22 "A price at a shop nobody can order from is not a price"):
 * closed-shops.yml opens every shop's own pages, and each card site's price run writes the listed shops' rows as sold out. Amber from the
 * second missed day: a shop is forgotten 72 hours after it was last read, and its counter prices would then lead our pages again. Never red.
 */
export async function closedShopsCheck(d: OpsDeps): Promise<CheckResult> {
  const id = "data:closed-shops";
  const area: OpsArea = "data";
  const title = "Shops that take no orders (every card site)";
  const r = await d.fetch(CLOSED_SHOPS_RAW_URL, { headers: { "User-Agent": "RiftCompareOpsMonitor/1.0" } });
  if (!r.ok) return unknown(d, id, area, title, `The daily list answered HTTP ${r.status} (the job has not run yet).`);
  const list = parseClosedShops(await r.json());
  if (!list) return unknown(d, id, area, title, "The daily list is not readable.");
  const age = hoursSince(new Date(list.at), d.now);
  if (age > 54) {
    return result(d, {
      id,
      area,
      title,
      severity: "warn",
      summary: `The list is ${Math.round(age)} hours old. At 72 hours, shops that only hand orders over the counter can be shown as the cheapest again.`,
      action: 'Tell Claude: "the list of shops that take no orders has stopped". It reads the last run of closed-shops.yml.',
    });
  }
  return result(d, { id, area, title, severity: "ok", summary: `${Object.keys(list.shops).length} of ${list.read.toLocaleString("en-US")} shops say on their own pages that they take no online orders, or post none.` });
}

/**
 * Local events (DECISIONS.md 2027-01-02): tcgcompare's "Local events" job reads the shops' own tickets every morning onto its `events`
 * branch and each single-game site copies its game's file. Amber from the second missed day; the pages hide the local list at a week, so
 * red from five days leaves two to fix it. Also amber when a game the sites show has lost nearly all its events.
 */
export const EVENTS_META_URL = "https://raw.githubusercontent.com/Specifxx/tcgcompare/events/meta.json";
export async function localEventsCheck(d: OpsDeps): Promise<CheckResult> {
  const id = "data:local-events";
  const area: OpsArea = "data";
  const title = "Local events (every card site)";
  const r = await d.fetch(EVENTS_META_URL, { headers: { "User-Agent": "RiftCompareOpsMonitor/1.0" } });
  if (!r.ok) return unknown(d, id, area, title, `The events list answered HTTP ${r.status} (the job has not run yet).`);
  const meta = (await r.json()) as { updated?: string; counts?: Record<string, number> };
  const at = Date.parse(meta.updated ?? "");
  if (!Number.isFinite(at)) return unknown(d, id, area, title, "The events list is not readable.");
  const age = hoursSince(new Date(at), d.now);
  const counts = meta.counts ?? {};
  const thin = ["riftbound", "lorcana", "magic", "pokemon", "onepiece"].filter((g) => (counts[g] ?? 0) < 20);
  if (age > 54 || thin.length) {
    return result(d, {
      id,
      area,
      title,
      severity: age > 120 ? "crit" : "warn",
      summary: age > 54 ? `The shops' events were last read ${Math.round(age / 24)} days ago. The events pages hide their local list at seven.` : `Almost no events found for ${thin.join(", ")}.`,
      action: 'Tell Claude: "the local events job has stopped or is finding nothing". It reads the last run of tcgcompare\'s events.yml.',
    });
  }
  return result(d, { id, area, title, severity: "ok", summary: `${Object.values(counts).reduce((a, b) => a + b, 0).toLocaleString("en-US")} dates at local shops, read ${Math.round(age)} hours ago.` });
}

/**
 * Bing URL submission (DECISIONS.md 2026-11-10 "Bing URL submission"): bing-submit.yml sends the small sites' best URLs
 * to Bing once a day and publishes data/hq/bing-submit.json. This reads that file: pages in Bing per site, and whether
 * any submit failed. A refused submit or a target site missing from (or unverified in) the owner's Bing Webmaster account
 * is a warn: the sites still work, they just stay out of Bing. Never crit (a red job run is the jobs check's to mail).
 */
export async function bingSubmitCheck(d: OpsDeps): Promise<CheckResult> {
  const id = "seo:bing-submit";
  const area: OpsArea = "site";
  const title = "Bing indexing (small sites)";
  const r = await d.fetch("https://raw.githubusercontent.com/Specifxx/TCGEmpire/main/data/hq/bing-submit.json", { headers: { "User-Agent": "RiftCompareOpsMonitor/1.0" } });
  if (!r.ok) return unknown(d, id, area, title, `The submission summary answered HTTP ${r.status} (the job has not run yet).`);
  const f = (await r.json()) as { generatedAt?: string; status?: string; sites?: { host?: string; indexed?: number | null; status?: string }[] };
  if (f.status === "not configured") return unknown(d, id, area, title, "No BING_API_KEY secret: nothing is submitted to Bing.");
  const sites = Array.isArray(f.sites) ? f.sites.filter((s) => typeof s?.host === "string") : [];
  const counts = sites.map((s) => `${s.host} ${s.indexed ?? "?"}`).join(", ");
  const age = f.generatedAt ? hoursSince(new Date(f.generatedAt), d.now) : Infinity;
  const failed = sites.filter((s) => (s.status ?? "").startsWith("failed"));
  const missing = sites.filter((s) => /not in this Bing|not verified/.test(s.status ?? ""));
  const problems: string[] = [];
  if ((f.status ?? "").startsWith("failed")) problems.push(`the job could not read Bing (${f.status})`);
  if (age > 60) problems.push(`the summary is ${Number.isFinite(age) ? humanAge(age) : "of unknown"} old`);
  if (failed.length) problems.push(`submit failed for ${failed.map((s) => `${s.host} (${(s.status ?? "").slice(8, 80)})`).join(", ")}`);
  if (missing.length) problems.push(`not verified in the owner's Bing Webmaster account: ${missing.map((s) => s.host).join(", ")}`);
  if (problems.length) {
    return result(d, {
      id,
      area,
      title,
      severity: "warn",
      summary: `Pages in Bing: ${counts || "none read"}. Problem: ${problems.join("; ")}.`,
      action: 'Tell Claude: "the Bing indexing check is amber; look at the latest Bing URL submission run on TCGEmpire".',
    });
  }
  return result(d, { id, area, title, severity: "ok", summary: `Pages in Bing: ${counts}. Sites under 25 get their best URLs submitted daily.` });
}

/**
 * Riot's ban news and official Legacy reveals, compared with what our watcher published (fast-news-watch.yml, docs/fast-news.md).
 * It reads Riot's pages itself, so it notices a watcher that stopped, a post it refused and a page whose shape changed alike. Two
 * hours' grace, for the watcher reads at least every half hour (scripts/fast-news-watch.sh).
 */
export async function fastNewsCheck(d: OpsDeps): Promise<CheckResult> {
  const id = "site:fast-news";
  const area: OpsArea = "site";
  const title = "Fast news from Riot";
  const headers = { "User-Agent": "RiftCompareOpsMonitor/1.0 (+https://riftcompare.com)" };
  const ours = async (file: string) => {
    const r = await d.fetch(`https://raw.githubusercontent.com/Specifxx/TCGEmpire/main/src/lib/fast-news/data/${file}`, { headers });
    if (!r.ok) throw new Error(`${file} on main answered HTTP ${r.status}`);
    return r.json();
  };
  const page = async (path: string) => {
    const r = await d.fetch(`https://playriftbound.com/en-us/${path}/`, { headers });
    return r.ok ? r.text() : null;
  };
  const waves = ((await ours("bans.json")) as { waves: { url: string }[] }).waves;
  const ignored = ((await ours("ignored.json")) as { ignore: { url: string }[] }).ignore;
  const why = ((await ours("problems.json")) as { problems: { url: string; why: string }[] }).problems;
  const news = await page("news");
  if (!news) return unknown(d, id, area, title, "Riot's news page did not answer.");
  const bad = (summary: string) =>
    result(d, { id, area, title, severity: "crit", summary, action: 'Tell Claude: "a Riot news post is not on RiftCompare; follow docs/fast-news.md".' });

  let posts;
  try {
    posts = newsItems(news);
  } catch (e) {
    return bad(`Riot's news page changed shape, so new bans are not picked up: ${msg(e)}.`);
  }
  const known = new Set([...waves, ...ignored].map((w) => w.url));
  const missing = posts.filter((p) => isBanHeadline(p.title) && p.published.slice(0, 10) > HAND_UPDATED && !known.has(p.url) && hoursSince(new Date(p.published), d.now) > 2);
  if (missing.length) {
    return bad(`Not on the site: ${missing.map((m) => `"${m.title}" (${m.url}): ${why.find((w) => w.url === m.url)?.why ?? "the watcher has not read it"}`).join("; ")}.`);
  }
  if (isBeforeLegacyRelease(d.now)) {
    const gallery = await page("card-gallery");
    if (!gallery) return unknown(d, id, area, title, "Riot's card gallery did not answer.");
    const held = parseGallery(await ours("legacy-gallery.json"));
    let cards;
    try {
      cards = galleryOf(gallery);
    } catch (e) {
      return bad(`Riot's card gallery changed shape, so official Legacy cards are not picked up: ${msg(e)}.`);
    }
    // A few are normal just after a reveal; the watcher is at most a run behind.
    const behind = mergeGallery(held, cards, LEGACY_SET_CODE, iso(d)).length - held.length;
    if (behind > 5) return bad(`Riot's gallery shows ${behind} Legacy cards that ours does not have.`);
  }
  return result(d, { id, area, title, severity: "ok", summary: `Every Riot ban post since ${HAND_UPDATED} is on the site (${waves.length} read by the watcher), and its official Legacy cards match.` });
}

export async function runChecks(d: OpsDeps): Promise<CheckResult[]> {
  const out: CheckResult[] = [];
  const add = async (id: string, area: OpsArea, title: string, fn: () => Promise<CheckResult | CheckResult[]>) => out.push(...(await guarded(d, id, area, title, fn)));

  await add("db:operational", "databases", "Main database answering", () => databaseReachable(d));
  await add("neon:operational", "databases", "Main database: monthly transfer", () => neonTransfer(d, "operational"));
  await add("neon:history", "databases", "History database: monthly transfer", () => neonTransfer(d, "history"));
  await add("site:fast-news", "site", "Fast news from Riot", () => fastNewsCheck(d));
  await add("data:public-snapshot", "databases", "Safety-net copy of prices", async () => publicSnapshot(d));

  let token: string | null = null;
  await add("ebay:auth", "ebay", "eBay API keys", async () => {
    const a = await ebayAuth(d);
    token = a.token;
    return a.check;
  });
  await add("ebay:quota", "ebay", "eBay daily call allowance", () => ebayQuota(d, token));
  await add("ebay:data", "ebay", "eBay data", () => ebayData(d));

  await add("data:prices", "data", "Store prices", () => priceFreshness(d));
  await add("data:history", "data", "Daily price history", async () => historyFiles(d));
  await add("data:gold-tools", "data", "Premium tools' data (Rift, Dex, MTG)", () => goldTools(d));
  await add("data:new-set", "data", "New Riftbound set on TCGplayer", () => newSetDetected(d));
  await add("jobs", "site", "Scheduled jobs", () => scheduledJobs(d));
  await add("deploy:production", "site", "Latest production build", () => deployState(d));
  await add("site:live", "site", "Live site", () => siteProbe(d));
  await add("site:live-freshness", "site", "Live \"prices updated\" label", () => liveFreshness(d));
  await add("site:share-pictures", "site", "Pictures of shared links", () => sharePictures(d));
  await add("site:store-votes", "site", "Store thumbs up / down (every site)", () => storeVotes(d));
  await add("site:pull-rates", "site", "Community pull rates", () => pullRates(d));
  await add("site:firewall", "site", "Firewall settings (Dex, MTG, TCG Prices)", () => firewallSettings(d));
  await add("site:report-forms", "site", "Report forms can save (every site)", () => reportFormsCheck(d));
  await add("site:ai-readers", "site", "AI assistants can open our pages", () => aiReadersCheck(d));
  await add("data:closed-shops", "data", "Shops that take no orders (every card site)", () => closedShopsCheck(d));
  await add("data:local-events", "data", "Local events (every card site)", () => localEventsCheck(d));
  await add("discord:bot", "site", "Discord price bot", () => discordBot(d));
  await add("discord:members", "site", "Discord hub members", () => discordMembers(d));
  await add("partner:dexcompare", "data", "DexCompare store prices (Pokémon)", () => dexcompareIndex(d));
  await add("data:family-feeds", "data", "Sister-site deal feeds", () => familyFeedsCheck(d));

  await add("stripe", "money", "Stripe", () => stripeChecks(d));
  await add("stores:unlinked", "money", "Stores plan: stores waiting for their report", () => storePlansUnlinked(d));
  await add("money:premium-passes", "money", "Premium passes (Day, Week, Month) and Founder Lifetime", () => premiumPasses(d));
  await add("money:deal-alerts", "money", "Premium deal alerts", () => dealAlerts(d));
  await add("money:partners", "money", "Partner programme (guide writers and creators)", () => partnerProgramme(d));
  await add("loyalty:checkins", "site", "Member check-ins", async () => memberCheckins(d));
  await add("stores:codes", "money", "Store partner codes", async () => storeCodesRecheck(d));
  await add("amazon:prices", "money", "Amazon prices (Creators API)", () => amazonPrices(d));
  await add("fetchtcg:row", "money", "Fetch TCG row (card pages)", () => fetchtcgRow(d));
  await add("awin:programmes", "money", "Awin programmes", () => awinProgrammes(d));
  await add("site:self", "email", "Email and site settings", () => siteSelfChecks(d));
  await add("inbox:waiting", "inbox", "Inbox", () => inboxWaiting(d));
  return out;
}
