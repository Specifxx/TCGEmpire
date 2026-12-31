// qv0, the quick view holdout (constants and the <head> script; no client code, so the root layout can import it).
// Owner, 2026-12-22: "wonder if quick view opens actually something good - what happens if we remove it", then picked "Rift 50/50 test,
// 29 Dec-12 Jan" on the decision card. 8-21 Dec: 22% of Rift visitors opened a quick view (about 3 each) but only 71 of 2,271 buy
// clicks (3%) happened inside one; on DexCompare and MTG Compare the quick view carries 31-44% of buy clicks, so they are not tested.
// Arm "on": today. Arm "off": a tap that would open a card or sealed quick view goes straight to that product's own page instead
// (SEO is the same either way: every tile is a real link). One coin per browser (localStorage `qv0-arm`, 50/50), tossed by
// QV0_BOOT_SCRIPT in <head>, which marks <html data-qv0="<arm>">. Event `rift_qv0` k = "<arm>:<stage>": seen (the visit's first tap
// on a quick view entry, in either arm, before the arms differ), then the rest of the visit's first buy, paid and tcg click (whole
// visit: a click on the product page counts as much as one in the pop-up). Reader line "rc-qv0" (lib/earnings/experiments.ts), the
// control "on" first. Goals buy and paid, guard buy; the cut rule applies from day 2. 29 Dec 2026 to 12 Jan 2027, sequential.
export const QV0_KEY = "qv0-arm";
export const QV0_START = "2026-12-29T00:00:00Z";
// Ended early 31 Dec 2026: the "off" arm lost (buy clickers per seen visitor 27% off vs 40% on, paid 12% vs 22%); everyone keeps the quick view.
export const QV0_END = "2026-12-31T00:00:00Z";
export type Qv0Arm = "on" | "off";

export const QV0_BOOT_SCRIPT = `(function(){try{var n=Date.now();if(n<${Date.parse(QV0_START)}||n>=${Date.parse(QV0_END)})return;var v=localStorage.getItem("${QV0_KEY}");if(v!=="on"&&v!=="off"){v=Math.random()<0.5?"on":"off";localStorage.setItem("${QV0_KEY}",v);}document.documentElement.setAttribute("data-qv0",v);}catch(e){}})();`;
