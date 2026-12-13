// Christmas 2026 last send dates (owner, 2026-12-14: "position our sites with a good draw in strategy for last minute
// christmas gifts"). The national carriers' own published dates, read 13-14 Dec 2026, for the markets we price. These are
// the dates a STORE must post by, not order-by dates: a store needs time to pack, so the page tells buyers to order a
// couple of working days earlier and to check the store's own Christmas cut-off. Never invent a date; a market with no
// single national date (Europe, Singapore) gets the plain advice instead. Same file in every card site; set it again each
// year only from the carriers' own pages. PURE.

export interface SendDate {
  service: string;
  /** ISO date, the last recommended day to post. */
  date: string;
  note?: string;
}

export interface CarrierDates {
  market: "US" | "CA" | "UK" | "AU" | "NZ";
  place: string;
  carrier: string;
  source: string;
  dates: SendDate[];
  footnote?: string;
}

export const XMAS_YEAR = 2026;

export const XMAS_SEND_DATES: CarrierDates[] = [
  {
    market: "US",
    place: "United States",
    carrier: "USPS",
    source: "https://www.usps.com/holiday/holiday-shipping-dates.htm",
    dates: [
      { service: "Ground Advantage", date: "2026-12-17" },
      { service: "Priority Mail", date: "2026-12-18" },
      { service: "Priority Mail Express", date: "2026-12-19" },
    ],
    footnote: "Lower 48 states. Alaska and Hawaii are earlier.",
  },
  {
    market: "CA",
    place: "Canada",
    carrier: "Canada Post",
    source: "https://www.canadapost-postescanada.ca/cpc/en/our-company/holiday-sending-guidelines.page",
    dates: [
      { service: "Regular Parcel", date: "2026-12-10", note: "across Canada (16 Dec in your region, 21 Dec local)" },
      { service: "Expedited Parcel", date: "2026-12-14", note: "across Canada (18 Dec in your region, 22 Dec local)" },
      { service: "Xpresspost", date: "2026-12-22", note: "23 Dec local" },
      { service: "Priority", date: "2026-12-23" },
    ],
  },
  {
    market: "UK",
    place: "United Kingdom",
    carrier: "Royal Mail",
    source: "https://www.royalmail.com/christmas/last-posting-dates",
    dates: [
      { service: "Tracked 48", date: "2026-12-19" },
      { service: "Tracked 24 / 1st Class", date: "2026-12-21" },
      { service: "Special Delivery Guaranteed", date: "2026-12-23" },
    ],
  },
  {
    market: "AU",
    place: "Australia",
    carrier: "Australia Post",
    source: "https://auspost.com.au/personal/sending/christmas-sending-dates",
    dates: [
      { service: "Parcel Post", date: "2026-12-21", note: "between eastern states and SA (22 Dec within the same state; 18 Dec to or from WA)" },
      { service: "Express Post", date: "2026-12-23", note: "22 Dec from WA or the NT" },
    ],
    footnote: "Metro areas, lodged by 2:30pm. NT and regional addresses need longer.",
  },
  {
    market: "NZ",
    place: "New Zealand",
    carrier: "NZ Post",
    source: "https://www.nzpost.co.nz/personal/christmas-sending-dates-2026",
    dates: [
      { service: "Economy", date: "2026-12-18" },
      { service: "Courier", date: "2026-12-22" },
    ],
    footnote: "Rural addresses can take up to three more working days.",
  },
];

/** Shown from 1 December to Christmas Eve (with half a day of slack for cached pages and time zones). */
export function xmasDeliveryLive(now: number = Date.now()): boolean {
  return now >= Date.UTC(XMAS_YEAR, 11, 1) && now < Date.UTC(XMAS_YEAR, 11, 25, 12);
}

/** The "last-minute" stretch: from 14 December (offer-calendar's lastOrders) to Christmas Eve. */
export function xmasLastMinute(now: number = Date.now()): boolean {
  return now >= Date.UTC(XMAS_YEAR, 11, 13, 12) && now < Date.UTC(XMAS_YEAR, 11, 25, 12);
}

/** "Thu 17 Dec" */
export function shortDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

/** The latest send date any carrier lists for a market (its fastest service). */
export function latestSend(market: CarrierDates["market"]): string | null {
  const c = XMAS_SEND_DATES.find((x) => x.market === market);
  return c ? c.dates.map((d) => d.date).sort().at(-1)! : null;
}

export const XMAS_ORDER_ADVICE =
  "These are the carriers' last recommended days to post. A store needs a day or two to pack, so order at least two working days earlier, and check the store's own Christmas cut-off at checkout.";

export const XMAS_OTHER_MARKETS = "In Europe and Singapore, dates vary by carrier and country: check the store's own Christmas cut-off.";

/** TCGplayer's own digital gift card: emailed, and the buyer can schedule it for Christmas morning (help.tcgplayer.com, read 14 Dec 2026). */
export const TCGPLAYER_GIFT_CARD_URL = "https://shop.tcgplayer.com/giftcard";
