// f1, the store fold A/B (constants and the <head> script; no client code, so the root layout can import it)
// f1, the store fold A/B (owner, 2026-12-17: "we want ... 80% of the buy clicks to be on eBay or TCG Player or Amazon ... we're
// giving the other ones too much room"). 3-16 Dec only 34% of RiftCompare's buy clicks reached a paying row; the store rows under
// the paid rows took the rest (sealed rows 659, the card quick view's stores 551). Arm "fold": a price list shows the paid rows, then
// ONLY the first store you can buy from (the cheapest, its price, badge and button untouched: the cheapest price is never hidden),
// then "Compare N more stores", which opens the rest in place. Arm "off": today. Nothing is re-ranked or renamed.
//
// One coin per browser (localStorage `f1-arm`, 50/50), tossed by F1_BOOT_SCRIPT in <head> before the first paint, which marks
// <html data-f1="<arm>">; globals.css folds `.f1-rest` in the fold arm, so the server HTML is one page for everyone and nothing moves.
// Outside the dates, or without storage: no mark, the control. buy_click carries `f1_arm`; `f1_seen` {f1_arm} fires once a visit
// where a list had something to fold, so the read is paid clickers per visitor who saw a list (the same sites' Dex/MTG twin is xp
// test f1). Read from 21 Dec (sequential), end 1 Jan 2027. The winner ships as an ordinary change.
export const F1_KEY = "f1-arm";
export const F1_START = "2026-12-18T00:00:00Z";
// ENDED 20 Dec 2026, every browser sees every store again (owner, 20 Dec: "If people look at our website and they think there's only
// eBay and TCG Player websites, then it's not actually useful at all ... other people should be able to click the other store prices
// as well ... I think it should all be there"). Outside the dates the boot script sets no data-f1, so nothing folds.
export const F1_END = "2026-12-20T06:00:00Z";
export type F1Arm = "off" | "fold";

export const F1_BOOT_SCRIPT = `(function(){try{var n=Date.now();if(n<${Date.parse(F1_START)}||n>=${Date.parse(F1_END)})return;var v=localStorage.getItem("${F1_KEY}");if(v!=="off"&&v!=="fold"){v=Math.random()<0.5?"off":"fold";localStorage.setItem("${F1_KEY}",v);}document.documentElement.setAttribute("data-f1",v);}catch(e){}})();`;

