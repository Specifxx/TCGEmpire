// bb1, "open the set" on the card list (/browse): constants and the <head> script (no client code, so the root layout can import it).
// Owner, 2026-12-18: "how do we boost our tcgplayer revenue … do some A/B tests starting immediately". /browse is RiftCompare's most
// viewed page after the home (3,227 views in the 28 days to 17 Dec) and a singles page: ~91% of TCGplayer commission comes from sealed,
// and a Rift sealed order earns about twice a singles order (A$7.70 vs A$3.50). cb1 already offers the set's box on card pages; this
// asks the same question one step earlier, where a visitor arrives. Arm "box": under the list's header, the booster box of the set the
// list is filtered to (else the featured set: the next set once it shows as new, otherwise the newest), in the visitor's market, the
// paid row (TCGplayer, else eBay) first as the button, the cheapest store named, the case as one line (components/browse/BrowseSetBox,
// the same pick as cb1). Arm "off": today's list (the holdout).
//
// One coin per browser (localStorage `bb1-arm`, 50/50), tossed by BB1_BOOT_SCRIPT before the first paint on /browse only, which marks
// <html data-bb="<arm>">; globals.css reserves the block's height in the box arm. Outside the dates or without storage: no mark,
// today's page. ONE event, `browse_box` {k}: "<arm>:seen" once a visit when /browse drew with an open box in the visitor's market, then
// that visit's first "<arm>:buy" (any buy click) and "<arm>:paid" (a paid link). Read sequentially (lib/earnings/experiments.ts bb1)
// from 21 Dec, end 1 Jan. Remove rule: if paid is not up, or buy falls, the block goes; if paid is up with buy flat or up, it ships.
export const BB1_KEY = "bb1-arm";
export const BB1_START = "2026-12-18T00:00:00Z";
export const BB1_END = "2027-01-02T00:00:00Z";
export type Bb1Arm = "off" | "box";

export const BB1_BOOT_SCRIPT = `(function(){try{var n=Date.now();if(n<${Date.parse(BB1_START)}||n>=${Date.parse(BB1_END)})return;var v=localStorage.getItem("${BB1_KEY}");if(v!=="off"&&v!=="box"){if(location.pathname!=="/browse")return;v=Math.random()<0.5?"off":"box";localStorage.setItem("${BB1_KEY}",v);}document.documentElement.setAttribute("data-bb",v);}catch(e){}})();`;
