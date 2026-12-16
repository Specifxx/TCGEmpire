// Fetch TCG's affiliate portal, read once a day (owner, 2026-12-17: "add this to our earnings dashboard").
//
// Fetch has no reporting API (Dhanish, 2026-12-14) and its portal (fetchtcg.com/affiliates/portal) shows only
// running totals for code BCOMPARE: referrals, "A$X earned" and "A$Y not paid yet". A scheduled Claude in Chrome
// read in the owner's signed-in Chrome copies those three numbers to /api/admin/earnings/fetchtcg, which books
// the growth since the last read as one ManualEarning entry on the read's day (so the dashboard's day and week
// views move when Fetch's total moves) and keeps the read itself as a marker row (tag "portal": amountCents is
// the unpaid amount, units the referrals). Marker rows are never earnings. Hand entries still count: the delta is
// always "portal total minus everything already booked", so a hand entry is never counted twice.

/** ManualEarning.tag of a portal-read marker row. */
export const PORTAL_TAG = "portal";

export interface PortalRead {
  referrals: number;
  /** Lifetime earned, in `currency`'s minor units. */
  earnedCents: number;
  /** Earned but not paid out yet. */
  unpaidCents: number;
  currency: string;
}

const money = (s: string) => Math.round(Number(s.replace(/,/g, "")) * 100);

/** Reads the portal page's text (document.body.innerText). Null when the numbers are not all there. */
export function parsePortalText(text: string): PortalRead | null {
  const t = text.replace(/\s+/g, " ");
  const ref = t.match(/(\d[\d,]*)\s+referrals?\b/i);
  const earned = t.match(/(A\$|NZ\$|US\$|\$)\s?([\d,]+(?:\.\d{1,2})?)\s+earned/i);
  const unpaid = t.match(/(A\$|NZ\$|US\$|\$)\s?([\d,]+(?:\.\d{1,2})?)\s+not paid yet/i);
  if (!ref || !earned) return null;
  const currency = { "A$": "AUD", "NZ$": "NZD", "US$": "USD", $: "AUD" }[earned[1].toUpperCase()] ?? "AUD";
  return {
    referrals: Number(ref[1].replace(/,/g, "")),
    earnedCents: money(earned[2]),
    // "not paid yet" is missing once everything is paid.
    unpaidCents: unpaid ? money(unpaid[2]) : 0,
    currency,
  };
}

/** What a read books: the portal's total less what is already booked (hand entries included). */
export function portalDelta(earnedCents: number, bookedCents: number): number {
  return earnedCents - bookedCents;
}

/** A sane read: whole numbers, nothing negative, unpaid never above earned. */
export function validPortalRead(r: Partial<PortalRead> | null | undefined): r is PortalRead {
  if (!r) return false;
  const ints = [r.referrals, r.earnedCents, r.unpaidCents].every((n) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 100_000_000);
  return ints && (r.unpaidCents as number) <= (r.earnedCents as number) && typeof r.currency === "string" && /^[A-Z]{3}$/.test(r.currency);
}

export interface PortalMarker {
  day: string;
  amountCents: number;
  units: number | null;
  currency: string;
  note: string | null;
}

export interface FetchPortalView {
  /** The newest read's day, referrals, unpaid and lifetime earned (minor units of `currency`). */
  readDay: string;
  referrals: number;
  unpaidCents: number;
  earnedCents: number | null;
  currency: string;
}

/** Note on a marker row: `earned:<cents>`, so the lifetime total survives without a schema change. */
export const markerNote = (r: PortalRead) => `earned:${r.earnedCents}`;

export function portalView(markers: readonly PortalMarker[]): FetchPortalView | null {
  const m = [...markers].sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  if (!m) return null;
  const earned = m.note?.match(/earned:(\d+)/);
  return { readDay: m.day, referrals: m.units ?? 0, unpaidCents: m.amountCents, earnedCents: earned ? Number(earned[1]) : null, currency: m.currency };
}
