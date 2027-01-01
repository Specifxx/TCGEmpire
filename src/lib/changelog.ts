// The public changelog (/changelog), 2026-12-21: what changed on RiftCompare that a shopper can see, newest first, written
// plainly and dated by the day it reached the live site. `from` says who asked when a visitor did (never a username); left out
// for our own changes. Add a line with every visible change; never invent one. Each entry has its DECISIONS.md entry.
export interface Change {
  /** YYYY-MM-DD */
  date: string;
  what: string;
  from?: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "21 Dec 2026", the same for every visitor and the server (no locale, no time zone). */
export function changeDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export const CHANGES: readonly Change[] = [
  {
    date: "2027-01-01",
    what: "A new account starts with the card you were just looking at: watch its price or add it to your collection in one tap, without searching for it again.",
  },
  {
    date: "2026-12-24",
    what: "A ticket to a shop's Pre-Rift event no longer counts as the price of a Pre-Rift Kit.",
  },
  {
    date: "2026-12-23",
    what: "An eBay copy with a very low price and a high postage no longer counts as a card's lowest price.",
  },
  {
    date: "2026-12-23",
    what: "Boxes and decks: a single deck, a single card or a box opened on a stream no longer counts as the price of the whole product, and in the EU a Cardmarket price far under what shops ask is left out.",
  },
  {
    date: "2026-12-23",
    what: "Set lists, the price guide, graded prices and the sale pages now open with one price, the store that has it and the day it was read.",
  },
  {
    date: "2026-12-23",
    what: "Graded copies no longer count as a card's ordinary eBay price, and promo and metal cards lost the old prices in their charts that belonged to another version.",
  },
  {
    date: "2026-12-23",
    what: "A card page now opens with the day, the cheapest price and the store that has it, before the card's name.",
  },
  {
    date: "2026-12-23",
    what: "Shops that only hand orders over at the counter, or that have stopped taking orders, now show as sold out and no longer count as the cheapest.",
  },
  {
    date: "2026-12-23",
    what: "A link to a set, a card gallery, the card movers or a guide now shows real cards when you post it on Reddit or Discord.",
  },
  {
    date: "2026-12-23",
    what: "The home, sealed and Radiance pages now open with today's cheapest booster box, the store that has it and the day we checked.",
  },
  {
    date: "2026-12-22",
    what: "Card movers: a card now counts as up or down only when its price really moved, not when one odd listing came or went.",
  },
  {
    date: "2026-12-22",
    what: "Promo, metal and regional cards: each shop price now sits on the right version. Some metal cards had shown the price of the ordinary promo.",
  },
  {
    date: "2026-12-22",
    what: "Virtual packs now follow Riot's published slots and odds for every set, and the whole pack opens on your screen.",
  },
  { date: "2026-12-22", what: "Legacy: the spoilers post opens with the cards revealed so far, and the Signature cards have a page of their own." },
  {
    date: "2026-12-21",
    what: "On phones, the ad strip at the top of every page is gone, and the home page gets to the products sooner.",
    from: "a visitor who found too much to click before seeing a product",
  },
  { date: "2026-12-21", what: "The side ads beside the page are gone, and so are the Amazon card-care picks under the card and sealed lists." },
  {
    date: "2026-12-21",
    what: "Legacy: sign up on the pre-order page for one email when a real store has it in stock at or under its published MSRP.",
    from: "buyers who only buy at MSRP",
  },
  {
    date: "2026-12-20",
    what: "No more pop-ups, and the countdown timer is gone for good.",
    from: "visitors, including readers on r/riftboundtcg",
  },
  { date: "2026-12-20", what: "Every store's price shows again: no store is hidden behind a \"Compare more stores\" click." },
  {
    date: "2026-12-20",
    what: "The quick view's cheapest price now has its own button to that store, and a price we could not read says so instead of looking empty.",
  },
  { date: "2026-12-20", what: "The newest guides and posts are back near the top of the home page." },
];
