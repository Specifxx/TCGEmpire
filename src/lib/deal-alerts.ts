// DEAL ALERTS (owner, 2026-12-16: "boost our subscription model and MRR … copy some of what Pricempire does";
// DECISIONS.md "Deal alerts: Pricempire's Smart Alerts as a Premium feature").
//
// A Premium member saves ONE filter on the Deal Finder: their market, the smallest gap under TCGplayer's market
// price (minPct) and an optional price ceiling (maxCents). After each price import lib/deal-alerts-run.ts emails
// at most one digest a day of the cards that match and were never sent to them before. Free visitors see the same
// form; saving it opens the upgrade dialog (surface "gate:deal-alert"). The Deal Finder's free top 3 is unchanged,
// and no price is hidden anywhere: every card's cheapest price stays free on its own page.
//
// Client-safe: no server imports. The route, the run, the form and the tests read the same constants.

export const DEAL_ALERT_PCTS = [10, 20, 30, 40] as const;
export const DEAL_ALERT_DEFAULT_PCT = 20;
/** At most this many cards in one email. */
export const DEAL_ALERT_EMAIL_ROWS = 10;
/** Ids remembered as sent per member (oldest dropped first). */
export const DEAL_ALERT_SENT_CAP = 400;
/** One digest per member per day: never twice within this many hours. */
export const DEAL_ALERT_MIN_GAP_HOURS = 20;
/** Saving a ceiling above this is refused (cents, in the market's currency). */
export const DEAL_ALERT_MAX_CEILING_CENTS = 10_000_000;
/** The surface the upgrade dialog records when a free visitor tries to save one. */
export const DEAL_ALERT_SURFACE = "gate:deal-alert";
/**
 * No email before this moment (2026-12-27 00:00 UTC). The project's Brevo/Resend sending is full with the
 * Christmas and giveaway mail from 16 to 26 Dec (coordinator, 2026-12-16), so members may save filters now and
 * the first digests go out after it. Before it the run only counts (a dry run).
 */
export const DEAL_ALERT_SENDS_FROM = Date.UTC(2026, 11, 27);

export function dealAlertSendsOpen(now: number = Date.now()): boolean {
  return now >= DEAL_ALERT_SENDS_FROM;
}

export interface DealAlertInput {
  market: string;
  minPct: number;
  maxCents: number | null;
}

/** Validates a saved filter. Returns the clean value, or an error sentence. */
export function parseDealAlertInput(
  body: unknown,
  markets: readonly string[],
): { ok: true; value: DealAlertInput } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const market = typeof b.market === "string" ? b.market.toUpperCase() : "";
  if (!markets.includes(market)) return { ok: false, error: "Pick a market." };
  const minPct = Number(b.minPct);
  if (!(DEAL_ALERT_PCTS as readonly number[]).includes(minPct)) return { ok: false, error: "Pick how far under market." };
  let maxCents: number | null = null;
  if (b.maxCents !== null && b.maxCents !== undefined && b.maxCents !== "") {
    const n = Math.round(Number(b.maxCents));
    if (!Number.isFinite(n) || n <= 0 || n > DEAL_ALERT_MAX_CEILING_CENTS) return { ok: false, error: "That price ceiling doesn't look right." };
    maxCents = n;
  }
  return { ok: true, value: { market, minPct, maxCents } };
}

export interface DealCandidate {
  cardId: string;
  buyCents: number;
  belowPct: number;
}

export function parseSentIds(s: string | null | undefined): Set<string> {
  return new Set((s ?? "").split(",").filter(Boolean));
}

/** The new matches for one filter, best gap first, at most DEAL_ALERT_EMAIL_ROWS. Input is the market's ranked deals. */
export function matchDeals<T extends DealCandidate>(deals: readonly T[], filter: DealAlertInput, sent: ReadonlySet<string>): T[] {
  return deals
    .filter((d) => d.belowPct >= filter.minPct && (filter.maxCents == null || d.buyCents <= filter.maxCents) && !sent.has(d.cardId))
    .sort((a, b) => b.belowPct - a.belowPct)
    .slice(0, DEAL_ALERT_EMAIL_ROWS);
}

/** The sent list after an email: old ids kept, new ones appended, capped from the oldest end. */
export function nextSentIds(prev: string | null | undefined, added: readonly string[]): string {
  const ids = [...parseSentIds(prev)].filter((id) => !added.includes(id));
  ids.push(...added);
  return ids.slice(-DEAL_ALERT_SENT_CAP).join(",");
}

/** True when this member was emailed too recently for another digest today. */
export function sentTooRecently(lastSentAt: Date | null | undefined, now: number = Date.now()): boolean {
  return !!lastSentAt && now - lastSentAt.getTime() < DEAL_ALERT_MIN_GAP_HOURS * 3_600_000;
}

export function dealAlertSummary(f: DealAlertInput, formatPrice: (cents: number) => string): string {
  return `${f.minPct}%+ under TCGplayer market${f.maxCents != null ? `, under ${formatPrice(f.maxCents)}` : ""}`;
}
