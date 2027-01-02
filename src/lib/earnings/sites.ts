import { addDays, mergeDays, tagGroup, TAG_NAMES, toDisplay, type DayAmount, type SourceResult } from "./core";

// COST AND EARNINGS PER SITE (2026-10-30, owner: "an easy centralized way of
// looking at the costs that each website costs to run on Vercel, and the
// earnings this brings"). DECISIONS.md, "Vercel cost per site from the billing API".
//
// Earnings per site come from the tags every affiliate link already carries
// (eBay customid, TCGplayer sharedid: rc-, oc-, dex-, ky- …, see tagGroup);
// Stripe, AdSense and Mediavine are RiftCompare's alone. Vercel cost per site
// comes from Vercel's FOCUS billing export (GET /v1/billing/charges), which tags
// every usage charge with the project it belongs to. A charge with no project
// (seats, add-ons) and every other cost line is "Shared".
//
// PURE: costs.ts fetches the charges; this parses and adds them up.

/** One day's Vercel charge for one project, as the billing API reports it. */
export interface ProjectCharge {
  day: string;
  project: string; // Vercel project name, or "" for team-wide charges
  currency: string;
  cents: number;
}

/** Vercel adds 10% Australian GST to every invoice; the billing API leaves it out. */
export const VERCEL_TAX = 1.1;

/**
 * Parse the billing API's JSONL into per-project, per-day charges. Domain
 * purchases and renewals are skipped: those are entered by hand on the
 * dashboard (docs/earnings-dashboard-setup.md, Part 5), and counting them here
 * too would add them twice.
 *
 * The total is what Vercel invoices (2027-01-02, checked against 5ZMDVEAX-0042 to the cent: usage $239.19, less the
 * plan's $20 credit, plus the $20 Pro fee, plus $23.93 tax = $263.11). EffectiveCost is usage before the credit, and the
 * credit equals the Pro fee, so the Pro row is left out and tax is added. Costs are summed unrounded: most rows are under
 * half a cent, and rounding each one first lost about US$0.45 a day. (A team using under $20 a month would read low.)
 */
export function vercelCharges(jsonl: string): ProjectCharge[] {
  const m = new Map<string, ProjectCharge>();
  for (const line of jsonl.split("\n")) {
    const s = line.trim();
    if (!s) continue;
    let r: Record<string, unknown>;
    try {
      r = JSON.parse(s) as Record<string, unknown>;
    } catch {
      continue;
    }
    const service = `${r.ServiceName ?? ""} ${r.SkuId ?? ""}`;
    if (/domain/i.test(service)) continue;
    const day = String(r.ChargePeriodStart ?? "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    if (r.ServiceName === "Pro") continue;
    // BilledCost reads about $0 in the first days of a cycle, while the credit lasts; EffectiveCost is even.
    const cents = Number(r.EffectiveCost ?? r.BilledCost ?? 0) * 100 * VERCEL_TAX;
    if (!Number.isFinite(cents) || !cents) continue;
    const tags = (r.Tags && typeof r.Tags === "object" ? r.Tags : {}) as Record<string, unknown>;
    const project = String(tags.ProjectName ?? tags.ProjectId ?? "").trim();
    const currency = String(r.BillingCurrency ?? "USD").toUpperCase();
    const k = `${day}|${project}|${currency}`;
    const p = m.get(k);
    if (p) p.cents += cents;
    else m.set(k, { day, project, currency, cents });
  }
  // Hundredths of a cent are kept, so small projects are not rounded away either.
  const rows = [...m.values()].map((p) => ({ ...p, cents: Math.round(p.cents * 100) / 100 })).filter((p) => p.cents);
  return rows.sort((a, b) => a.day.localeCompare(b.day) || a.project.localeCompare(b.project));
}

export const projectDays = (rows: readonly ProjectCharge[]): DayAmount[] => mergeDays(rows.map(({ day, currency, cents }) => ({ day, currency, cents })));

/** Every site, keyed by its affiliate-tag prefix, with how its Vercel project may be named. */
export const SITES: { key: string; label: string; project: RegExp }[] = [
  // riftboundstocks.com is its own site, not RiftCompare: its Vercel project (about US$3.61 a 28 days) was counted in
  // RiftCompare's row until 2026-12-13 (owner: "riftboundstocks should be added to the earnings report"). Matched first,
  // and RiftCompare's regex skips the name.
  { key: "rbs", label: "RiftboundStocks", project: /riftboundstocks/ },
  { key: "rc", label: "RiftCompare", project: /rift(?!boundstocks)|tcgempire/ },
  { key: "oc", label: "OP Compare", project: /^op|onepiece|one-piece/ },
  { key: "dex", label: "DexCompare", project: /dex|pokemon/ },
  { key: "mtg", label: "MTG Compare", project: /mtg|magic/ },
  { key: "gundam", label: "Gundam Compare", project: /gundam/ },
  { key: "lorcana", label: "Lorcana Compare", project: /lorcana/ },
  { key: "ygo", label: "YGO Compare", project: /ygo|yugioh/ },
  { key: "wgc", label: "WargameCompare", project: /wargame/ },
  { key: "figure", label: "FigureCompare", project: /figure/ },
  { key: "ky", label: "KaeYoung", project: /kaeyoung|kyoung|k-young/ },
  { key: "sc", label: "ScentCompare", project: /scent/ },
  { key: "wax", label: "SportsCardCompare", project: /waxcompare|sportscard/ },
  { key: "cc", label: "CamCompare", project: /cam/ },
  { key: "motor", label: "MotorCompare", project: /motor/ },
  { key: "ce", label: "Compare Empire", project: /compareempire|compare-empire/ },
  { key: "cyberpunk", label: "Cyberpunk Compare", project: /cyberpunk/ },
  { key: "bandai", label: "BandaiCompare", project: /bandai/ },
  { key: "tcgprices", label: "TCG Prices", project: /tcgprices|tcgcompare/ },
  { key: "brick", label: "BrickCompare", project: /brickcompare/ },
  // tcgprices.app/singles since 2026-12-01; its own Vercel project, tags (tcgsdb-…) and tcgsinglesdb.com domain
  // (owner, 2026-12-04: "tcg singles db domain is missing").
  { key: "tcgsdb", label: "TCG Singles DB", project: /tcgsinglesdb|tcgsdb/ },
  // tcgreleasedates.com (owner, 2026-12-04): the SEO proof of concept, release calendar and pre-order prices; tags trd-….
  { key: "trd", label: "TCG Release Dates", project: /tcgreleasedates|releasedates/ },
  // ripthebox.com (owner, 2026-12-11): Rip the Box, a pack opener with real TCGplayer prices; tags rtb-….
  { key: "rtb", label: "Rip the Box", project: /ripthebox/ },
  // fabcompare.app and swucompare.com (owner, 2026-12-18): Flesh and Blood and Star Wars: Unlimited sealed sites; tags fab-… and swu-….
  { key: "fab", label: "FabCompare", project: /fabcompare/ },
  { key: "swu", label: "SWUCompare", project: /swucompare/ },
];
export const SHARED = "shared";

// A hand-entered cost (a domain, a tool) belongs to a site when its label names it:
// "sportscardcompare.com domain" is SportsCardCompare's, not the shared row's
// (2026-11-09, owner: "the costs need to be updated for sportscardcompare").
// Matches the site's name or its Vercel project name with spaces and punctuation
// ignored; no match stays shared.
const ALSO_NAMED: Record<string, string[]> = { wax: ["waxcompare"] };
const squash = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "");
export function siteForLabel(label: string): string | undefined {
  const l = squash(label);
  if (!l) return undefined;
  return SITES.find((s) => [s.label, ...(ALSO_NAMED[s.key] ?? [])].some((n) => l.includes(squash(n))))?.key;
}

/** Which site a Vercel project belongs to; an unknown project keeps its own name, a team-wide charge is shared. */
export function siteForProject(project: string): string {
  const p = project.trim().toLowerCase();
  if (!p) return SHARED;
  return SITES.find((s) => s.project.test(p))?.key ?? `project:${p}`;
}

// Earnings that carry no tag but belong to one site: RiftCompare's Premium plan and Stores (Stripe), its ads.
export const SOURCE_SITE: Partial<Record<SourceResult["key"], string>> = { stripe: "rc", adsense: "rc", mediavine: "rc", goaffpro: "", fetchtcg: "" };

/** eBay, TCGplayer and Amazon are split by their tags; whatever a total has beyond them is "No tag". */
export const splitByTag = (s: SourceResult): boolean => !!s.tags && (s.key === "ebay" || s.key === "tcgplayer" || s.key === "amazon");

export interface SiteRow {
  key: string;
  label: string;
  earned: number; // display cents
  vercel: number; // this site's Vercel project(s)
  other: number; // shared row only: Anthropic and the costs entered by hand
  net: number;
}

export function siteLabel(key: string): string {
  if (key === SHARED) return "Shared (Vercel plan, AI, other costs)";
  if (key === "") return "No tag (eBay app sales, Cardboard Hero)";
  if (key.startsWith("project:")) return `Vercel project ${key.slice(8)}`;
  return SITES.find((s) => s.key === key)?.label ?? TAG_NAMES[key] ?? key.toUpperCase();
}

/**
 * Earned, Vercel cost and net per site for the days from..to (inclusive), in
 * `display`. `otherCosts` (Anthropic, entries made by hand) go to the shared
 * row, so the rows add up to the dashboard's own profit. Every site is listed,
 * even at zero, so a site that costs money and earns nothing is visible.
 */
export function siteLedger(
  sources: readonly SourceResult[],
  vercel: readonly ProjectCharge[],
  otherCosts: readonly DayAmount[],
  from: string,
  to: string,
  display: string,
): SiteRow[] {
  const rows = new Map<string, SiteRow>();
  const row = (key: string) => {
    const r = rows.get(key) ?? { key, label: siteLabel(key), earned: 0, vercel: 0, other: 0, net: 0 };
    rows.set(key, r);
    return r;
  };
  for (const s of SITES) row(s.key);
  const inRange = (day: string) => day >= from && day <= to;
  const cents = (d: { cents: number; currency: string }) => toDisplay(d.cents, d.currency, display);
  for (const s of sources) {
    if (splitByTag(s)) {
      let tagged = 0;
      for (const t of s.tags!) {
        if (!inRange(t.day)) continue;
        row(tagGroup(t.tag).key).earned += cents(t);
        tagged += cents(t);
      }
      const rest = s.days.filter((d) => inRange(d.day)).reduce((n, d) => n + cents(d), 0) - tagged;
      if (rest > 0) row("").earned += rest;
      continue;
    }
    for (const d of s.days) if (inRange(d.day)) row(SOURCE_SITE[s.key] ?? SHARED).earned += cents(d);
  }
  for (const c of vercel) if (inRange(c.day)) row(siteForProject(c.project)).vercel += cents(c);
  for (const d of otherCosts) if (inRange(d.day)) row(d.site && SITES.some((x) => x.key === d.site) ? d.site : SHARED).other += cents(d);
  const out = [...rows.values()].map((r) => ({ ...r, net: r.earned - r.vercel - r.other }));
  const last = (k: string) => (k === SHARED ? 2 : k === "" ? 1 : 0);
  return out.sort((a, b) => last(a.key) - last(b.key) || b.net - a.net || a.label.localeCompare(b.label));
}

/** The first and last day of the `days` days ending `end`. */
export const span = (end: string, days: number): [string, string] => [addDays(end, -(days - 1)), end];
