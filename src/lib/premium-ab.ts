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
// pab2 (P2, re-aimed 3 Dec; second week to 21 Dec, the playbook maximum): the upgrade DIALOG, not /premium. The 3 Dec read
// found /premium reaches a handful of signed-out visitors a week while the
// dialog opens for hundreds, and most checkouts start there; /premium could
// never reach 150 a side. A is today's dialog (Monthly selected first); B opens
// it on Annual. The price, the trial and both plans are unchanged: only which
// one is selected when it opens (PremiumDialog). Metric: premium_checkout_started
// with pk per pab_seen visitor (pab_seen fires when the dialog opens to sell),
// second read: plan mix and cash, since Annual is paid up front.

//
// pab3 (P4, 21-28 Dec; action A27): the welcome toast a NEW account sees when it lands back on its page. A is today's toast
// ("Your free account is ready" + "Get set up"); B offers the one-off Day Pass instead (US$0.99, never renews; no trial, Bill's
// 11 Dec rule). 9 of the 13 paying members on 15 Dec subscribed on the day they made their account. Exposure: pab_seen {pk} when
// the toast shows (SignupWelcome). Goal: premium_checkout_started with pk, which a pass checkout now sends too (PremiumPasses).

//
// pab4 (P9, 29 Dec 2026 - 5 Jan 2027; growth plan lever 2): the upgrade dialog, where most checkouts start. A is today's
// dialog, whose only pass mention is one small text line under the plan button. B shows a full-width secondary button,
// "Try a day for US$0.99", in its place: the one-off pass (never renews, nothing to cancel) as the low-commitment step,
// since no trial exists any more and the pass has had almost no starts. Price, plans and the plan button are unchanged.
// Exposure: pab_seen {pk} when the dialog opens to sell (as P2). Goal: premium_checkout_started with pk (plan or pass).
// The 1 Jan price rise falls inside the window and reaches both arms alike.

export interface PabTest {
  key: "pab1" | "pab2" | "pab3" | "pab4";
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
  end: Date.UTC(2026, 11, 21), // Mon 21 Dec 2026 00:00 UTC (second week, 13 Dec: the read waits on a browser)
};

export const PAB3: PabTest = {
  key: "pab3",
  start: Date.UTC(2026, 11, 21), // Mon 21 Dec 2026 00:00 UTC
  end: Date.UTC(2026, 11, 28), // Mon 28 Dec 2026 00:00 UTC
};

export const PAB4: PabTest = {
  key: "pab4",
  start: Date.UTC(2026, 11, 29), // Tue 29 Dec 2026 00:00 UTC (a day after P4: the code rides the 28 Dec release)
  end: Date.UTC(2027, 0, 5), // Tue 5 Jan 2027 00:00 UTC
};

/** Every /premium test, in order. Windows never overlap (tests/premium-ab.test.ts). */
export const PAB_TESTS: readonly PabTest[] = [PAB1, PAB2, PAB3, PAB4];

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

/**
 * For surfaces with no boot script (the upgrade dialog): the visitor's arm in the running
 * test, flipping and keeping the coin on first sight. Null outside every window or when
 * storage is unavailable (then the visitor sees A and sends no pk).
 */
export function pabEnsureArm(now: number = Date.now()): PabArm | null {
  const t = pabCurrent(now);
  if (!t || typeof window === "undefined") return null;
  const have = pabArm(now);
  if (have) return have;
  try {
    const v: PabArm = Math.random() < 0.5 ? "a" : "b";
    window.localStorage.setItem(t.key, v);
    return window.localStorage.getItem(t.key) === v ? v : null;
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
