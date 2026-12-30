"use client";

import { useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { INVITE } from "@/lib/loyalty";

// The referral program's first-ever UI. The server side has been complete for
// a while — ReferralCapture writes the ?ref= cookie on any landing, and
// Nothing anywhere generated or showed a member their invite link, so the
// channel sat at exactly zero. This card turns every member into a free-account
// acquisition channel. The reward is member points (no cash, no Premium).
//
// Since 5 Dec 2026 (Bill: "give points only") the reward is member points, not Premium time: the card names INVITE.points
// and the rule that earns them. The server half is lib/loyalty.ts INVITE and lib/loyalty-server.ts claimInvite. The
// profile page always renders this card.
export function ReferralLinkCard({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      trackEvent("referral_link_copied");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard blocked — the input below is selectable by hand */
    }
  }

  return (
    <div id="invite" className="card-surface mt-5 scroll-mt-24 p-5">
      <h2 className="font-bold text-white">Invite a friend</h2>
      <p className="mt-1 text-sm text-slate-400">
        Share your link, or tap Share on any page while signed in. When a friend creates a free account and confirms their email,
        and checks in on {INVITE.qualifyDays} different days, you earn{" "}
        <span className="font-semibold text-gold">{INVITE.points} member points</span>
        {" "}(up to {INVITE.monthlyCap} friends a month). Points earn you days of Premium in your member rewards.
      </p>
      <div className="mt-3 flex gap-2">
        <input
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          className="input flex-1 text-xs"
          aria-label="Your referral link"
        />
        <button type="button" onClick={copy} className="btn-primary shrink-0 text-sm">
          {copied ? "Copied ✓" : "Copy link"}
        </button>
      </div>
    </div>
  );
}
