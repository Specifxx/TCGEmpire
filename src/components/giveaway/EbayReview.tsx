"use client";

import { useEffect, useState, type FormEvent } from "react";
import { purchaseLine } from "./GiveawayPanel";

// The eBay reviewer's controls (/giveaway/review): sign in to the test account, open each site's giveaway as it, and report simulated
// purchases, which run through the same code as eBay's own report (lib/ebay-bonus-review.ts).
interface SiteState {
  site: string;
  name: string;
  url: string;
  entered: boolean;
  points: number;
  fromEbay: number;
  mark: string | null;
  purchases: { day: string; status: "pending" | "confirmed" | "returned"; countsFrom: string }[];
}
type Answer = { sites?: SiteState[]; url?: string; error?: string; status: number };

async function call(body: Record<string, unknown>): Promise<Answer> {
  try {
    const r = await fetch("/api/giveaway/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
    return { ...((await r.json().catch(() => ({}))) as object), status: r.status };
  } catch {
    return { error: "Couldn't reach the server. Try again.", status: 0 };
  }
}

const STEPS = [
  { action: "purchase", label: "1. Report a purchase", hint: "eBay reports a sale as pending. No points yet." },
  { action: "approve", label: "2. Skip 31 days, approved", hint: "The return window has passed and eBay approved it: +50." },
  { action: "return", label: "3. Report a return", hint: "eBay reports it as reversed: the 50 points are taken away." },
];
const button = "rounded-lg border border-white/20 px-3 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-50";

export function EbayReview() {
  const [sites, setSites] = useState<SiteState[] | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void call({ action: "state" }).then((a) => {
      setSites(a.sites ?? null);
      setReady(true);
    });
  }, []);

  async function run(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const a = await call(body);
    setBusy(false);
    if (a.error) {
      setError(a.error);
      if (a.status === 401) setSites(null);
    } else if (a.url) window.location.assign(a.url);
    else setSites(a.sites ?? null);
  }

  function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run({ action: "login", user: f.get("user"), password: f.get("password") });
  }

  const err = error && (
    <p className="mt-3 text-sm text-red-400" role="alert">
      {error}
    </p>
  );
  if (!ready) return <div className="mt-6 min-h-[220px]" aria-busy="true" />;
  if (!sites)
    return (
      <form onSubmit={login} className="mt-6 max-w-sm rounded-2xl border border-white/10 bg-white/[0.04] p-4">
        <label className="block text-sm font-semibold">
          User name
          <input name="user" required autoComplete="username" autoCapitalize="none" className="mt-1 w-full rounded-lg border border-white/15 bg-transparent px-3 py-2 text-base font-normal" />
        </label>
        <label className="mt-3 block text-sm font-semibold">
          Password
          <input name="password" type="password" required autoComplete="current-password" className="mt-1 w-full rounded-lg border border-white/15 bg-transparent px-3 py-2 text-base font-normal" />
        </label>
        <button type="submit" disabled={busy} className="btn-primary mt-4 w-full">
          {busy ? "Signing in…" : "Sign in"}
        </button>
        {err}
      </form>
    );

  return (
    <div className="mt-6">
      <p className="text-sm opacity-85">
        You&apos;re signed in as the test account. Open a site&apos;s giveaway and press Enter, then use any eBay link there: its <code>customid</code> ends in this
        account&apos;s code. A real purchase takes over 30 days to count, so the buttons below report a simulated one through the same code that reads your report.
      </p>
      {err}
      {sites.map((s) => (
        <section key={s.site} className="mt-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4" aria-label={s.name}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{s.name}</h2>
            {s.site === "rift" ? (
              <a href="/giveaway" className={button}>
                Open its giveaway
              </a>
            ) : (
              <button type="button" className={button} disabled={busy} onClick={() => run({ action: "open", site: s.site })}>
                Sign in on {s.name}
              </button>
            )}
          </div>
          <p className="mt-2 text-sm">
            {s.entered ? (
              <>
                <b>{s.points} points</b>, {s.fromEbay} of them from eBay purchases. Code on its eBay links: <code>{s.mark}</code>
              </>
            ) : (
              <>Not entered yet. {s.site === "rift" ? "Open its giveaway and press Enter." : `Sign in, then press Enter at ${s.url.replace("https://", "")}/giveaway.`}</>
            )}
          </p>
          {s.entered && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {STEPS.map((x) => (
                <div key={x.action}>
                  <button type="button" className={`${button} w-full`} disabled={busy} onClick={() => run({ action: x.action, site: s.site })}>
                    {x.label}
                  </button>
                  <p className="mt-1 text-xs opacity-70">{x.hint}</p>
                </div>
              ))}
            </div>
          )}
          {s.purchases.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm">
              {s.purchases.map((p, i) => (
                <li key={i}>{purchaseLine(p, 50)}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <button type="button" className={`${button} mt-4`} disabled={busy} onClick={() => run({ action: "clear" })}>
        Clear the simulated purchases
      </button>
    </div>
  );
}
