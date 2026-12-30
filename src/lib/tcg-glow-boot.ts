// tg1, the TCGplayer row glow A/B (constants and the <head> script; no client code, so the root layout can import it).
// Owner, 2026-12-18: "TCG player is our biggest lever … the price rows should be more focused on TCG player. Maybe TCG player can
// have a bit of a glow." 1-17 Dec tagged earnings per click (RiftCompare tags against Vercel buy_click): TCGplayer A$0.28 against eBay
// A$0.16 pooled over Rift, Dex, MTG, OP and TCG Prices; Rift alone A$0.32 against A$0.38, which is why it is a test here, not a switch.
// Arm "glow": a TCGplayer buy link in a price list (TG1_SURFACES) gets a ring, and its row (a <tr> or <li> holding it) a soft blue wash
// and a blue left edge (globals.css, tg1 block; CSS only, nothing moves, the Ad tag stays, no row is called the cheapest). Arm "off":
// today. One coin per browser (localStorage `tg1-arm`, 50/50), tossed by TG1_BOOT_SCRIPT in <head> before the first paint, which marks
// <html data-tg1="<arm>">. Event `rift_tg1` k = "<arm>:<stage>": seen (a list with a TCGplayer row was drawn, once a visit), then the
// visit's first buy, paid and tcg click. Reader line "rc-tg1" (lib/earnings/experiments.ts), pooled by hand with the xp test tg1 on
// Dex, MTG and TCG Prices. Goal TCGplayer clicks per visit, guard paid. 19 Dec to 30 Dec 2026, sequential.
export const TG1_KEY = "tg1-arm";
export const TG1_START = "2026-12-19T00:00:00Z";
/** Ended three days early (owner, 2026-12-30: "Why are we sending triple the buy clicks to TCGPlayer than eBay"): only TCGplayer's row was lit. */
export const TG1_END = "2026-12-30T07:00:00Z";
export type Tg1Arm = "off" | "glow";
/** The OutboundLink surfaces that are rows of a price list (card table, sealed list, the quick views, the US row). */
export const TG1_SURFACES: ReadonlySet<string> = new Set(["table", "table_pinned", "sealed_row", "sealed_pinned", "modal"]);

export const TG1_BOOT_SCRIPT = `(function(){try{var n=Date.now();if(n<${Date.parse(TG1_START)}||n>=${Date.parse(TG1_END)})return;var v=localStorage.getItem("${TG1_KEY}");if(v!=="off"&&v!=="glow"){v=Math.random()<0.5?"off":"glow";localStorage.setItem("${TG1_KEY}",v);}document.documentElement.setAttribute("data-tg1",v);}catch(e){}})();`;
