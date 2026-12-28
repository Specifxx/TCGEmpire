// dfn1, the Deal Finder name A/B (constants and the <head> script; no client code, so the root layout can import it).
// Owner, 2026-12-17: "can we do some A/B testing on the wording of deal finder with arbitrage and flip finder etc." The Premium
// tool at /tools/deal-finder is shown under one of three names, everywhere a visitor reads it in the app: the header and phone
// menus, the footer, the Premium page's feature rows and comparison table, the upsell boxes (Movers, home band, share unlock,
// deal proof, market records, alerts) and the tool page's own breadcrumb, h1 and "How it works" heading.
//   deal  "Deal Finder"       (the control, today)
//   flip  "Flip Finder"
//   arb   "Arbitrage Finder"
// SEO IS UNTOUCHED: the server HTML always says "Deal Finder" (titles, meta, JSON-LD, URL, the h1's text, llms.txt, FAQ copy). A
// variant only draws its name over it with CSS (components/DealFinderName.tsx, globals.css `.dfn`), so crawlers and every cached
// page read today's words and nothing moves on load.
//
// One coin per browser (localStorage `dfn1-arm`, a third each), tossed by DFN1_BOOT_SCRIPT in <head> before the first paint on any
// page (the menu carries the name on every page), which marks <html data-dfn="<arm>">. No coin for crawlers. Independent of every
// other test's coin. Counted through ONE event, `dfn` {k} (lib/deal-finder-name.ts): "<arm>:seen" once a visit, then that visit's
// first "<arm>:open" (reached the Deal Finder), "<arm>:prem" (reached /premium), "<arm>:checkout" (started a Premium checkout) and
// "<arm>:buy" (any buy click; the guard). OP Compare runs the same test on the same event, pooled. Read sequentially
// (lib/earnings/experiments.ts, dfn1-flip and dfn1-arb against deal) from 19 Dec, end 1 Jan. The winner ships as an ordinary change.
export const DFN1_KEY = "dfn1-arm";
export const DFN1_START = "2026-12-19T00:00:00Z";
export const DFN1_END = "2027-01-02T00:00:00Z";
// FLIP CUT (2026-12-27, the 20 Dec cut rule): "Flip Finder" lost buy clicks (196 vs 250 for Deal Finder, counts at the coin's
// even split, p 0.007; OP 28 vs 65). From DFN1_FLIP_END a flip browser sees "Deal Finder" again and is no longer counted;
// deal vs arb runs on to DFN1_END.
export const DFN1_FLIP_END = "2026-12-27T09:00:00Z";
export const DFN1_ARMS = ["deal", "flip", "arb"] as const;
export type Dfn1Arm = (typeof DFN1_ARMS)[number];
export const DFN1_NAMES: Record<Dfn1Arm, string> = { deal: "Deal Finder", flip: "Flip Finder", arb: "Arbitrage Finder" };

export const DFN1_BOOT_SCRIPT = `(function(){try{var n=Date.now();if(n<${Date.parse(DFN1_START)}||n>=${Date.parse(DFN1_END)})return;var v=localStorage.getItem("${DFN1_KEY}");if(v!=="deal"&&v!=="flip"&&v!=="arb"){if(navigator.webdriver||/bot|crawl|spider|slurp|preview|lighthouse/i.test(navigator.userAgent||""))return;var r=Math.random();v=r<1/3?"deal":r<2/3?"flip":"arb";localStorage.setItem("${DFN1_KEY}",v);}if(v==="flip"&&n>=${Date.parse(DFN1_FLIP_END)})return;document.documentElement.setAttribute("data-dfn",v);}catch(e){}})();`;
