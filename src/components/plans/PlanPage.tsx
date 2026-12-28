"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  DIAMOND_PRICE, GOLD_PRICE, PASS_LINE, RANK, TIERS, TIER_NAME, TOOL_COMPARE, perMonth, savingPct, usd, yearSaving,
  type CompareCell, type Tier, type TierPrice,
} from "@/lib/plans";
import { PLAN_SITE } from "@/lib/plan-config";
import {
  buyPass, downgradeToSilver, openBilling, startDiamond, startPlan, switchToAnnual, upgradeToGold, useCanBuy, useMemberInfo, usePlan, type MemberInfo,
} from "./plan-adapter";
import "./plans.css";

// THE PLAN PAGE (owner, 2026-12-25: "bronze, silver, gold, and then diamond"; 2026-12-28: "too much now and looks way too flashy. I
// want it more subtle"). A headline, the billing switch, four plain cards, one-off passes, the comparison folded away and four
// questions. No art, no gradients, nothing said twice. Every price comes from lib/plans.ts or the server; nothing here is a
// testimonial or a number we cannot show.

type Billing = "month" | "year";
const TAGLINE: Record<Tier, string> = {
  bronze: "Compare every store",
  silver: "Let us watch the prices",
  gold: "See what is moving, first",
  diamond: "For game stores",
};

function Check({ on = true }: { on?: boolean }) {
  return on ? (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="pl-check"><path d="m3 8.5 3.2 3.2L13 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
  ) : (
    <span className="pl-dash" aria-hidden="true">–</span>
  );
}

export function PlanPage({
  silver,
  member: given,
  note,
  passes = true,
  guarantee,
  after,
  region,
  checkoutLive = true,
  embedded = false,
}: {
  silver: TierPrice;
  /** The member's own plan, when the server knows it. Left out on sites that ask in the browser. */
  member?: MemberInfo | null;
  /** The price-rise line, when one is due. */
  note?: ReactNode;
  passes?: boolean;
  guarantee: string;
  after?: ReactNode;
  region?: string;
  checkoutLive?: boolean;
  /** Inside the member's dashboard (MemberHome): the switch, the cards and the comparison only. */
  embedded?: boolean;
}) {
  const state = usePlan();
  const member = useMemberInfo(given);
  const canBuy = useCanBuy();
  const [billing, setBilling] = useState<Billing>("year");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [store, setStore] = useState(false);
  /** A change to a paid plan waits for a second press, under a line that says what happens to the money. */
  const [sure, setSure] = useState<{ tier: Tier; text: string; yes: string; doing: string; fn: () => Promise<string | null> } | null>(null);
  const [asked, setAsked] = useState<Tier | null>(null);
  const table = useRef<HTMLDetailsElement>(null);
  const level = member?.level ?? state.level;
  const price: Record<Exclude<Tier, "bronze">, TierPrice> = useMemo(() => ({ silver, gold: GOLD_PRICE, diamond: DIAMOND_PRICE }), [silver]);

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const p = q.get("plan");
    if (p === "silver" || p === "gold" || p === "diamond") {
      setAsked(p);
      if (p === "diamond") setStore(true);
    }
    if (q.get("billing") === "monthly") setBilling("month");
    if (location.hash === "#compare" && table.current) table.current.open = true;
  }, []);

  // A member's switch opens on the way they already pay.
  useEffect(() => {
    if (member?.billing === "month") setBilling("month");
  }, [member?.billing]);

  async function run(key: string, fn: () => Promise<string | null>) {
    setBusy(key);
    setError(null);
    const e = await fn();
    if (e) {
      setError(e);
      setBusy(null);
    }
  }

  function action(t: Tier): ReactNode {
    if (sure?.tier === t)
      return (
        <div className="pl-sure" role="group" aria-label="Confirm the change">
          <p>{sure.text}</p>
          <button type="button" className="pl-btn is-solid" disabled={!!busy} onClick={() => run(t, sure.fn)}>{busy === t ? sure.doing : sure.yes}</button>
          <button type="button" className="pl-btn is-quiet" disabled={!!busy} onClick={() => setSure(null)}>Not now</button>
        </div>
      );
    if (t === "bronze")
      return level ? <span className="pl-btn is-quiet">Included</span> : <a className="pl-btn" href="/">{state.signedIn ? "You're on Bronze" : "Start comparing"}</a>;
    const mine = level && RANK[level] === RANK[t];
    const ahead = level && RANK[level] > RANK[t];
    if (ahead && t === "silver" && member?.canGoSilver)
      return (
        <button type="button" className="pl-btn" disabled={!!busy} onClick={() => setSure({ tier: t, text: `Gold's tools go back to their top rows today. What is left of your Gold time comes off your next Silver bill, ${member.billing === "year" ? `${usd(price.silver.year)} a year` : `${usd(price.silver.month)} a month`}.`, yes: "Move to Silver", doing: "Moving…", fn: downgradeToSilver })}>Move to Silver</button>
      );
    if (ahead) return <span className="pl-btn is-quiet">Included in {TIER_NAME[level]}</span>;
    if (mine && !(member?.canCheckout)) {
      if (t !== "diamond" && member?.canSwitchAnnual && billing === "year" && member.billing === "month")
        return <button type="button" className="pl-btn is-solid" disabled={!!busy} onClick={() => setSure({ tier: t, text: `You pay ${usd(price[t].year)} for the year today, less what is left of this month.`, yes: "Pay for the year", doing: "Switching…", fn: switchToAnnual })}>{`Switch to yearly, ${usd(price[t].year)}`}</button>;
      return member?.canManage ? (
        <button type="button" className="pl-btn is-mine" disabled={!!busy} onClick={() => run(t, openBilling)}>{busy === t ? "Opening…" : "Your plan · Manage"}</button>
      ) : (
        <span className="pl-btn is-mine">Your plan</span>
      );
    }
    if (!canBuy) return null;
    if (!checkoutLive) return <a className="pl-btn" href="/contact">Ask us about {TIER_NAME[t]}</a>;
    if (t === "diamond")
      return store ? null : <button type="button" className="pl-btn" onClick={() => setStore(true)}>Get Diamond</button>;
    if (t === "gold" && level === "silver" && member?.canUpgradeGold)
      return <button type="button" className="pl-btn is-solid" disabled={!!busy} onClick={() => setSure({ tier: t, text: `You pay today for the rest of this ${member.billing === "year" ? "year" : "month"}, less what is left of Silver. Then ${member.billing === "year" ? `${usd(price.gold.year)} a year` : `${usd(price.gold.month)} a month`}.`, yes: "Upgrade now", doing: "Upgrading…", fn: upgradeToGold })}>Upgrade to Gold</button>;
    // A paying Silver member we cannot upgrade in place (a plan set to end, a failed card) never gets a second subscription.
    if (level && member && !member.canCheckout)
      return <button type="button" className="pl-btn" disabled={!!busy} onClick={() => run(t, openBilling)}>Manage your plan first</button>;
    return (
      <button type="button" className={`pl-btn ${t === "gold" ? "is-solid" : ""}`} disabled={!!busy} onClick={() => run(t, () => startPlan(t, billing, state))}>
        {busy === t ? "Opening checkout…" : `Get ${TIER_NAME[t]}`}
      </button>
    );
  }

  const card = (t: Tier) => {
    const p = t === "bronze" ? null : price[t];
    return (
      <article key={t} className={`pl-card is-${t} ${asked === t ? "is-asked" : ""}`} aria-labelledby={`pl-${t}`} data-tier={t}>
        <div className="pl-card-top">
          <h2 id={`pl-${t}`}>{TIER_NAME[t]}</h2>
          <p>{TAGLINE[t]}</p>
        </div>
        <div className="pl-price">
          <b>{p ? usd(billing === "year" ? perMonth(p) : p.month) : "$0"}</b>
          <span>{p ? "/mo" : "free for good"}</span>
        </div>
        <p className="pl-billed">{p && member?.canManage && level === t ? "You keep the price you joined at" : p ? (billing === "year" ? `Billed as ${usd(p.year)} a year` : "Billed every month") : "No card needed"}</p>
        <p className="pl-save">{p && billing === "year" ? `You save ${usd(yearSaving(p))} a year` : "\u00a0"}</p>
        <ul>
          {PLAN_SITE.bullets[t].map((b) => (
            <li key={b}><Check />{b}</li>
          ))}
        </ul>
        <div className="pl-act">
          {action(t)}
          {t === "diamond" && store && !(level === "diamond") && (
            <form
              className="pl-store"
              onSubmit={(e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                void run("diamond", () => startDiamond(billing, String(d.get("store") ?? ""), String(d.get("url") ?? ""), state));
              }}
            >
              <label>Store name<input name="store" required maxLength={80} autoComplete="organization" /></label>
              <label>Store website<input name="url" required inputMode="url" placeholder="yourstore.com" /></label>
              {level && <small>You already pay for {TIER_NAME[level]}. Diamond starts as its own plan, so turn {TIER_NAME[level]} off in billing once it is running.</small>}
              <button type="submit" className="pl-btn is-solid" disabled={!!busy}>{busy === "diamond" ? "Opening checkout…" : "Go to checkout"}</button>
            </form>
          )}
        </div>
      </article>
    );
  };

  const cell = (c: CompareCell) => (typeof c === "string" ? c : c ? <><Check /><span className="pl-sr">Yes</span></> : <><Check on={false} /><span className="pl-sr">No</span></>);
  const passesOn = passes && canBuy && checkoutLive && (!level || !!member?.canCheckout);

  const billingSwitch = (
    <div className="pl-switch" role="radiogroup" aria-label="Billing">
      <button type="button" role="radio" aria-checked={billing === "year"} onClick={() => setBilling("year")}>
        <span>Yearly <em>Save up to {Math.max(savingPct(silver), savingPct(GOLD_PRICE))}%</em></span>
      </button>
      <button type="button" role="radio" aria-checked={billing === "month"} onClick={() => setBilling("month")}>
        <span>Monthly</span>
      </button>
    </div>
  );

  return (
    <div className={`pl ${embedded ? "is-embedded" : ""}`}>
      {embedded ? (
        <div className="pl-change-top">
          <h2>Change your plan</h2>
          {member?.canManage && <p>To cancel, open <button type="button" disabled={!!busy} onClick={() => run("cancel", openBilling)}>Billing</button>. You keep your plan until the time you paid for ends.</p>}
          {billingSwitch}
          {note}
        </div>
      ) : (
      <section className="pl-hero">
        <h1>{PLAN_SITE.headline}</h1>
        <p className="pl-lead">{PLAN_SITE.subline}</p>
        {billingSwitch}
        {note}
      </section>
      )}

      {error && <p className="pl-error" role="alert">{error}</p>}
      <section className="pl-cards" id="top-pricing" aria-label="Plans">{(embedded ? TIERS.filter((t) => t !== "bronze") : TIERS).map(card)}</section>
      <p className="pl-terms" data-premium-terms>{guarantee} on Silver and Gold · Cancel any time · Secure payment by Stripe · Prices in US dollars</p>

      {passesOn && (
        <section className="pl-passes" id="passes" aria-labelledby="pl-passes-h">
          <div>
            <h2 id="pl-passes-h">Just need it for a day?</h2>
            <p>A pass opens everything in Silver. Pay once, it ends by itself.</p>
          </div>
          {PASS_LINE.map((p) => (
            <button key={p.id} type="button" disabled={!!busy} onClick={() => run(`pass-${p.id}`, () => buyPass(p.id, state))}>
              <b>{usd(p.price)}</b>
              <span>{busy === `pass-${p.id}` ? "Opening…" : `${p.name} pass`}</span>
            </button>
          ))}
        </section>
      )}

      <details className="pl-compare" id="compare" ref={table}>
        <summary>Compare every feature<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 6 4.5 4.5L12.5 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></summary>
        <div className="pl-table">
          <table>
            <thead>
              <tr>
                <th scope="col"><span className="pl-sr">Feature</span></th>
                {TIERS.map((t) => (
                  <th key={t} scope="col" className={`is-${t}`}>{TIER_NAME[t]}</th>
                ))}
              </tr>
            </thead>
            {[...PLAN_SITE.compare, ...TOOL_COMPARE].map((g) => (
              <tbody key={g.title}>
                <tr className="pl-group"><th scope="colgroup" colSpan={5}>{g.title}</th></tr>
                {g.rows.map((r) => (
                  <tr key={r.name}>
                    <th scope="row">{r.name}</th>
                    {r.cells.map((c, i) => <td key={TIERS[i]} className={`is-${TIERS[i]}`}>{cell(c)}</td>)}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </details>

      {!embedded && (
      <section className="pl-faq" aria-labelledby="pl-faq-h">
        <h2 id="pl-faq-h">Questions</h2>
        {[
          ["Do I have to pay to compare prices?", "No. The cheapest price at every store stays free for everyone, with no account."],
          ["Which prices are the tools built on?", "The public prices and stock of independent stores, read every day. Marketplaces are never used in them. They show what prices have done, not what comes next, and are not financial advice."],
          ["Can I change plan later?", "Yes. Silver moves up to Gold in one tap and you only pay the difference for the time left. You can cancel any time and keep your plan until the period you paid for ends."],
          ["Does one plan work on your other sites?", "Yes. Sign in with the same account on any Compare Empire card site that has Premium and your plan is there."],
        ].map(([q, a]) => (
          <details key={q}><summary>{q}</summary><p>{a}</p></details>
        ))}
      </section>
      )}
      {after}
    </div>
  );
}
