// THE BOXES AND CASES PROGRAMME'S ONE HOLDOUT (owner, 2026-12-18: "we need boxes and cases everywhere"; plan
// strategy/boxes-cases-plan-2026-12-18.md, S2; DECISIONS.md "Boxes and cases programme"). Constants and the <head> script only, no
// client code, so the root layout can import it. The SAME FILE in every card repo of the programme.
//
// Ten tests already run at once, so every always-on placement of the programme (the search sealed row, the guide "Open the set"
// block, the case line, the case chip, the last-viewed tile, the return card…) sits behind ONE coin instead of a test each:
// localStorage `bx-arm` = "on" (80%) or "hold" (20%), tossed by BX_BOOT_SCRIPT before the first paint on any page, marked
// <html data-bx="on|hold">. globals.css hides every `.bx-only` element unless data-bx="on", so the server HTML is the same for both
// arms (one page for Google) and nothing moves. Before BX_START no mark is set: the placements stay hidden (weekend rhythm: no new
// test Fri-Mon, so it starts Tue 22 Dec). From BX_END the holdout drops to 5% and stays as a standing control: a "hold" browser is
// re-tossed once (a quarter stay hold), a new browser holds with 5%.
// Counted through ONE event, `bx` {k: "<arm>:<stage>"}: "seen" once a visit, then the visit's first "buy" (any buy click), "paid"
// (a paid link), "sealed" (a paid link on a sealed product) and "case" (a click on a case). Reader lines bx-<site> and bx-all in
// RiftCompare's lib/earnings/experiments.ts, goal sealed, guard buy, sequential; final read 16 Jan 2027.
// Rankings (the sealed order of rails, search and lists) are NOT behind the coin: they change for everyone, read before and after.
export const BX_KEY = "bx-arm";
export const BX_START = "2026-12-22T00:00:00Z";
export const BX_END = "2027-01-16T00:00:00Z";
export const BX_HOLD = 0.2;
export const BX_HOLD_AFTER = 0.05;
export type BxArm = "on" | "hold";

export const BX_BOOT_SCRIPT = `(function(){try{var n=Date.now();if(n<${Date.parse(BX_START)})return;var late=n>=${Date.parse(BX_END)};var v=localStorage.getItem("${BX_KEY}");if(v!=="on"&&v!=="hold"){v=Math.random()<(late?${BX_HOLD_AFTER}:${BX_HOLD})?"hold":"on";localStorage.setItem("${BX_KEY}",v);if(late)localStorage.setItem("bx-re","1");}else if(late&&v==="hold"&&!localStorage.getItem("bx-re")){v=Math.random()<0.25?"hold":"on";localStorage.setItem("${BX_KEY}",v);localStorage.setItem("bx-re","1");}document.documentElement.setAttribute("data-bx",v);}catch(e){}})();`;

/** The CSS every site adds to its globals: a programme placement shows only in the "on" arm, from the start date. */
export const BX_CSS = `html:not([data-bx="on"]) .bx-only{display:none!important;}`;
