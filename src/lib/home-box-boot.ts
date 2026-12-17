// hb1, the box-first home A/B (constants and the <head> script; no client code, so the root layout can import it).
// Owner, 2026-12-17: "redesign the front page ... with singles as the front page feature listings and change it to sealed
// products ... and focus on booster boxes because booster packs aren't going to make us much money" (and: "we need to
// encourage people to buy cases"). The read the same day (30 days): ~91% of TCGplayer commission came from sealed pages, a
// sealed order earned A$7.70 against A$3.50 for a singles order, and packs were 5% of buy clicks or less on every site.
// Arm "box": right under the hero, a shelf of booster boxes and cases, the next set's pre-orders first, then released sets
// newest first, each tile with its cheapest open price in the visitor's market and the paid row (TCGplayer, eBay) when one is
// open; singles stay below (popular cards, search, the menu) and the shelf ends with a link to them. Arm "off": today's home.
//
// One coin per browser (localStorage `hb1-arm`, 50/50), tossed by HB1_BOOT_SCRIPT in <head> before the first paint on the
// home page only, which marks <html data-hb="<arm>">; globals.css reserves the shelf's height in the box arm, so nothing moves
// when the browser-only shelf draws. Outside the dates, or without storage: no mark, today's home. Counted through ONE event,
// `home_box` {k}: "<arm>:seen" once a visit when the home is drawn, then that visit's first "<arm>:buy" (any buy click, any
// page), "<arm>:paid" (a paid link) and "<arm>:nav" (left the home for another page of ours: not a bounce). Read sequentially
// (lib/earnings/experiments.ts, hb1) from 21 Dec, end 31 Dec. The winner ships as an ordinary change.
export const HB1_KEY = "hb1-arm";
export const HB1_START = "2026-12-18T00:00:00Z";
export const HB1_END = "2027-01-01T00:00:00Z";
export type Hb1Arm = "off" | "box";

export const HB1_BOOT_SCRIPT = `(function(){try{var n=Date.now();if(n<${Date.parse(HB1_START)}||n>=${Date.parse(HB1_END)})return;var v=localStorage.getItem("${HB1_KEY}");if(v!=="off"&&v!=="box"){if(location.pathname!=="/")return;v=Math.random()<0.5?"off":"box";localStorage.setItem("${HB1_KEY}",v);}document.documentElement.setAttribute("data-hb",v);}catch(e){}})();`;
