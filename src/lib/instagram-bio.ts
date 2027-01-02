// The @riftcompare link-in-bio list (src/app/ig, owner 2026-11-29). Pure, so tests/instagram-bio.test.ts can pin it.
export type Item = { title: string; what: string; href: string; slot: string; hot?: boolean };

// The deals page for the time of year (Sydney dates; the pages exist all year).
export function dealsLink(day: string): Item {
  const md = day.slice(5);
  if (md >= "11-20" && md <= "12-26") {
    if (md === "12-26") return { title: "Boxing Day deals", what: "The cheapest stores on every box today", href: "/boxing-day", slot: "deals", hot: true };
    if (md >= "12-02") return { title: "Christmas gift deals", what: "Boxes and decks under the usual price, in stock today", href: "/black-friday", slot: "deals", hot: true };
    return { title: "Black Friday deals", what: "Today's real store prices, cheapest first", href: "/black-friday", slot: "deals", hot: true };
  }
  if (md <= "01-31") return { title: "January sales", what: "The cheapest stores on every box today", href: "/january-sales", slot: "deals", hot: true };
  return { title: "Today's sealed deals", what: "Every box and pack, cheapest store first", href: "/sealed", slot: "deals", hot: true };
}

export function igItems(day: string): Item[] {
  return [
    dealsLink(day),
    { title: "Price any card", what: "Search a card: every store's price side by side", href: "/cards", slot: "cards" },
    { title: "Scan a card", what: "Point your phone at a card for its price", href: "/scan", slot: "scan" },
    { title: "This week's movers", what: "The singles rising and falling most", href: "/movers", slot: "movers" },
    { title: "Price alerts", what: "We email you when a card drops below your price", href: "/alerts", slot: "alerts" },
    ...(day <= "2026-12-14" ? [{ title: "Win a Miss Fortune, Captain alt art", what: "Free to enter, closes 14 Dec", href: "/giveaway", slot: "giveaway" }] : []),
    ...(day >= "2026-12-15" && day <= "2027-02-14" ? [{ title: "Win a Lee Sin, Centered promo", what: "Free to enter, closes 14 Feb", href: "/giveaway", slot: "giveaway" }] : []),
    { title: "Legacy pre-orders", what: "Every store's price on the next set", href: "/legacy-preorders", slot: "preorders" },
  ];
}

export function tagged(href: string, slot: string): string {
  const u = new URL(href, "https://riftcompare.com");
  u.searchParams.set("utm_source", "instagram");
  u.searchParams.set("utm_medium", "social");
  u.searchParams.set("utm_campaign", "bio");
  u.searchParams.set("utm_content", slot);
  return u.pathname + u.search;
}
