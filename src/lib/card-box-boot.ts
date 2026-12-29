// cb1, "open the set" on card pages (constants and the <head> script; no client code, so the root layout can import it).
// Owner, 2026-12-17: "We really need to get our TCGplayer earnings up". The read the same day (30 days): ~91% of TCGplayer
// commission came from sealed pages; a Rift sealed order earned A$7.70 against A$3.50 for a singles order; 55% of Rift's buy
// clicks were on singles, and a card page offered its set's sealed product only as one chip near the bottom ("Sealed <set>
// products"). TCGplayer stocks every Rift set's booster box (and Legacy's pre-order), so coverage is not the gap; the route is.
// Arm "box": right under the card's price comparison, the card's own set's booster box in the visitor's market, the paid row
// (TCGplayer, else eBay) first as the button, then the cheapest store and the store count as a link to the box's page, and the
// set's case as one line when one is open. Arm "off": today's card page.
//
// One coin per browser (localStorage `cb1-arm`, 50/50), tossed by CB1_BOOT_SCRIPT in <head> before the first paint on a card
// page only, which marks <html data-cb="<arm>">; globals.css reserves the block's height in the box arm, so nothing moves when
// the browser-only block draws. Outside the dates, or without storage: no mark, today's page. Counted through ONE event,
// `card_box` {k}: "<arm>:seen" once a visit when a card page whose set has an open box in the visitor's market is drawn, then
// that visit's first "<arm>:buy" (any buy click, any page) and "<arm>:paid" (a paid link). Read sequentially
// (lib/earnings/experiments.ts, cb1) from 21 Dec, end 1 Jan. The winner ships as an ordinary change.
export const CB1_KEY = "cb1-arm";
export const CB1_START = "2026-12-18T00:00:00Z";
// CUT 29 Dec 2026 by the cut rule (owner, 20 Dec): paid clickers per seen visitor 7.2% (box) vs 11.8% (off), buy flat; everyone
// gets "off" and the block stays hidden. DECISIONS.md, 2026-12-29.
export const CB1_END = "2026-12-29T00:00:00Z";
export type Cb1Arm = "off" | "box";

export const CB1_BOOT_SCRIPT = `(function(){try{var n=Date.now();if(n<${Date.parse(CB1_START)}||n>=${Date.parse(CB1_END)})return;var v=localStorage.getItem("${CB1_KEY}");if(v!=="off"&&v!=="box"){if(location.pathname.indexOf("/card/")!==0)return;v=Math.random()<0.5?"off":"box";localStorage.setItem("${CB1_KEY}",v);}document.documentElement.setAttribute("data-cb",v);}catch(e){}})();`;
