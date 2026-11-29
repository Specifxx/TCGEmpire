// PREMIUM PAGE A/B TESTS (Premium team, 2026-11-23; /mnt/project-files/ops/premium/
// playbook.md and tests.md). Client-safe: no server imports.
//
// One test at a time on /premium, Monday 00:00 UTC to the next Monday, its dates
// in code so it starts and stops without a deploy. Outside the window nobody is
// put in an arm and every arm-only block stays hidden.
//
// The coin is set by PAB_BOOT, an inline script that runs before the page paints,
// so the B block appears without a layout shift: the server renders it with
// `hidden pab1-b`, and globals.css shows it under html[data-pab1="b"]. The arm
// is kept in localStorage so a signed-out visitor who signs in and reaches
// /premium/start still carries it into premium_checkout_started (`pk`).
//
// pab1 (P1): A is today's page; B adds one line under the headline with the
// biggest real gap the Deal Finder shows today (a US store price under
// TCGplayer market). Metric: premium_checkout_started with pk per pab_seen
// visitor. Call on 7 Dec at p < 0.10 with 150+ visitors an arm.
//
// pab2 (P2): A is today's picker (Annual selected first); B opens the picker on
// Monthly. The price, the trial and both plans are unchanged: only which one is
// selected when the page loads (ProPricePicker). Most subscribers pick Monthly
// although Annual is the default, so the test asks whether leading with
// Monthly lifts checkout starts. Metric as
// P1 (premium_checkout_started with pk per pab_seen visitor), second read: plan
// mix and cash. If P1 needs a second week, move PAB2 back a week first.

export interface PabTest {
  key: "pab1" | "pab2";
  start: number;
  end: number;
}

export const PAB1: PabTest = {
  key: "pab1",
  start: Date.UTC(2026, 10, 30), // Mon 30 Nov 2026 00:00 UTC
  end: Date.UTC(2026, 11, 7), // Mon 7 Dec 2026 00:00 UTC
};

export const PAB2: PabTest = {
  key: "pab2",
  start: Date.UTC(2026, 11, 7), // Mon 7 Dec 2026 00:00 UTC
  end: Date.UTC(2026, 11, 14), // Mon 14 Dec 2026 00:00 UTC
};

/** Every /premium test, in order. Windows never overlap (tests/premium-ab.test.ts). */
export const PAB_TESTS: readonly PabTest[] = [PAB1, PAB2];

export type PabArm = "a" | "b";

/** The test running now, or null. */
export function pabCurrent(now: number = Date.now()): PabTest | null {
  return PAB_TESTS.find((t) => now >= t.start && now < t.end) ?? null;
}

/** Is a test running (any, or the one named)? */
export function pabActive(now: number = Date.now(), test?: PabTest): boolean {
  return test ? now >= test.start && now < test.end : pabCurrent(now) != null;
}

/** The visitor's arm in the running test, or null outside every window or before the boot script ran. Never assigns one. */
export function pabArm(now: number = Date.now()): PabArm | null {
  const t = pabCurrent(now);
  if (!t || typeof window === "undefined") return null;
  try {
    const v = window.localStorage.getItem(t.key);
    return v === "a" || v === "b" ? v : null;
  } catch {
    return null;
  }
}

/** The `pk` property for analytics events: "pab1-a", "pab2-b", or undefined (dropped by trackEvent). */
export function pabKey(now: number = Date.now()): string | undefined {
  const t = pabCurrent(now);
  const arm = pabArm(now);
  return t && arm ? `${t.key}-${arm}` : undefined;
}

/** Inline, before paint: inside a test's window, flip (or reuse) its coin and mark <html data-<key>>. */
export const PAB_BOOT = `(function(){try{var n=Date.now(),T=${JSON.stringify(PAB_TESTS.map((t) => [t.key, t.start, t.end]))};for(var i=0;i<T.length;i++){var t=T[i];if(n<t[1]||n>=t[2])continue;var k=t[0],v=localStorage.getItem(k);if(v!=="a"&&v!=="b"){v=Math.random()<0.5?"a":"b";localStorage.setItem(k,v)}document.documentElement.setAttribute("data-"+k,v)}}catch(e){}})()`;
