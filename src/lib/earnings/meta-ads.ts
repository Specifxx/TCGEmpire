import { RBA_ROWS } from "./rba-rates";
import type { DayAmount } from "./core";

// APPLYNOFURTHER'S META ADS ON THE EARNINGS DASHBOARD (2026-11-30, owner: "add ApplyNoFurther's ad
// spend … as a marketing expense line … live, exact figure from the Meta Ads API … in USD with the
// AUD conversion at the spend date … don't change any ad settings or spend"). DECISIONS.md.
// READ-ONLY: only GET /insights, never a write to the Marketing API.

/** The campaign's hard ceiling the owner set (US cents). */
export const ANF_AD_CAP_USD_CENTS = 25_000;

const COL: Record<string, number> = { USD: 1, GBP: 2, CAD: 3, EUR: 4 };

/** A$1 = x `currency` on `day` (RBA), using the latest row on or before it (the first row for earlier days). Null for AUD or an unknown currency. */
export function rbaRate(currency: string, day: string): number | null {
  const c = COL[currency.toUpperCase()];
  if (!c) return null;
  let row = RBA_ROWS[0];
  for (const r of RBA_ROWS) {
    if (r[0] <= day) row = r;
    else break;
  }
  return row[c] as number;
}

/** Cents of `currency` → AUD cents at the RBA rate of the spend day. */
export function toAudAt(cents: number, currency: string, day: string): number {
  const cur = currency.toUpperCase();
  if (cur === "AUD") return cents;
  const r = rbaRate(cur, day);
  if (!r) throw new Error(`No RBA rate for ${cur}`);
  return Math.round(cents / r);
}

/** Cents of `currency` → USD cents at the RBA rates of the spend day (cross via AUD). */
export function toUsdAt(cents: number, currency: string, day: string): number {
  const cur = currency.toUpperCase();
  if (cur === "USD") return cents;
  const usdPerAud = rbaRate("USD", day);
  if (!usdPerAud) throw new Error("No RBA USD rate");
  return Math.round(toAudAt(cents, cur, day) * usdPerAud);
}

export interface MetaSpendDay {
  day: string;
  /** Meta's `spend`, in the ad account's currency, in cents. */
  cents: number;
  currency: string;
}

/** Insights rows (time_increment=1, level=campaign) → one spend per day, for the campaigns `keep` accepts. */
export function metaSpendDays(
  rows: readonly { date_start?: string; spend?: string | number; account_currency?: string; campaign_id?: string; campaign_name?: string }[],
  keep: (r: { campaign_id?: string; campaign_name?: string }) => boolean,
  fallbackCurrency = "USD",
): MetaSpendDay[] {
  const m = new Map<string, MetaSpendDay>();
  for (const r of rows) {
    const day = String(r.date_start ?? "");
    const spend = Number(r.spend);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(spend) || spend <= 0 || !keep(r)) continue;
    const currency = String(r.account_currency || fallbackCurrency).toUpperCase();
    const key = `${day}|${currency}`;
    const cur = m.get(key);
    const cents = Math.round(spend * 100);
    if (cur) cur.cents += cents;
    else m.set(key, { day, cents, currency });
  }
  return [...m.values()].sort((a, b) => a.day.localeCompare(b.day));
}

/** Campaign filter: META_ADS_CAMPAIGN_ID (comma list) when set, else a campaign whose name says ApplyNoFurther. */
export function campaignFilter(ids: string | undefined): (r: { campaign_id?: string; campaign_name?: string }) => boolean {
  const list = (ids ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (list.length) return (r) => list.includes(String(r.campaign_id ?? ""));
  return (r) => /apply\s*-?\s*no\s*-?\s*further|(^|[^a-z])anf([^a-z]|$)/i.test(String(r.campaign_name ?? ""));
}

export interface AnfAdsSummary {
  usdCents: number;
  audCents: number;
  capUsdCents: number;
  firstDay: string | null;
  lastDay: string | null;
}

/** The expense days in AUD (each at its own spend date's RBA rate) and the USD / AUD totals for the panel. */
export function anfAds(spend: readonly MetaSpendDay[]): { days: DayAmount[]; summary: AnfAdsSummary } {
  let usd = 0;
  let aud = 0;
  const days: DayAmount[] = spend.map((s) => {
    const a = toAudAt(s.cents, s.currency, s.day);
    usd += toUsdAt(s.cents, s.currency, s.day);
    aud += a;
    return { day: s.day, currency: "AUD", cents: a };
  });
  return {
    days,
    summary: { usdCents: usd, audCents: aud, capUsdCents: ANF_AD_CAP_USD_CENTS, firstDay: spend[0]?.day ?? null, lastDay: spend.at(-1)?.day ?? null },
  };
}
