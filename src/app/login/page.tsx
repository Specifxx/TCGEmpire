import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { LoginSlides } from "@/components/account/LoginSlides";
import { getCurrentUser } from "@/lib/auth";
import { enabledProviders } from "@/lib/oauth";
import { pageAlternates } from "@/lib/seo";
import { sanitizeNextPath, POST_SIGN_IN_FALLBACK } from "@/lib/next-param";

// auth/utility — never indexed. The self-referencing canonical is what collapses
// the ?next= family: the navbar's sign-in link carries the current path as ?next=,
// so Googlebot can discover one /login?next=<path> variant per public URL (~1,600).
// Without a canonical each of those is a distinct URL burning crawl budget; with
// it they all consolidate to /login. (The link itself is also rel=nofollow — see
// components/UserMenu.tsx. Deliberately NOT robots-disallowed: a Disallow would
// stop Google seeing the noindex — see app/robots.ts.)
export const metadata: Metadata = {
  robots: { index: false },
  alternates: pageAlternates("/login"),
};

// One line of destination-specific persuasion, so a visitor bounced here off a
// gated feature (/watching, /portfolio redirect straight to /login?next=…)
// lands on a reason instead of a cold form. Unknown destinations get none.
const CONTEXT_LINES: Record<string, string> = {
  "/watching": "Sign in to see and manage every card you're watching in one place.",
  "/portfolio": "Sign in to track what your collection is worth, live.",
  "/profile": "Sign in to get back to your account.",
  "/dashboard": "Sign in to open your dashboard.",
  // The two tools whose signed-out preview promises the top three to a free
  // account (2026-09-23) — the line repeats that promise on the sign-in step.
  "/tools/deal-finder": "Create a free account to see today's top 3 Deal Finder deals.",
  "/tools/rising": "Create a free account to see the top 3 rising cards and why each one ranks.",
  // Best Basket (2026-09-25 lineup): a free account sees its OWN list's
  // delivered total; which store to buy each card from is Premium's. The line
  // says exactly that and no more. Value Finder, Rising Sealed and the Bulk
  // Pricer had lines here until they left the product — their URLs 301 to
  // free pages now (next.config.js), so no ?next= can carry them.
  "/tools/best-basket": "Create a free account to see what your list costs delivered. Premium shows which store to buy each card from.",
  // Demand Finder (Premium again, 2026-09-25): the top 10 most searched are
  // free to everyone, signed in or not, so the line promises nothing more.
  "/tools/demand": "Sign in to open Demand Finder. The top 10 most searched this week are free; the full most-searched and most-viewed lists are part of Premium.",
};

// Prefix matches, for destinations that are a family of paths: every game's
// save-your-score prompt passes its own page as ?next= (games/shared.tsx), and
// Best Basket's may carry a ?list=. Exact CONTEXT_LINES entries win.
const GAMES_LINE = "Create a free account to save your scores to the leaderboard.";
// The set tracker (2026-09-29): a released set's "I own this" ticks and the
// /portfolio/sets checklist. Free for the first 50 cards, and it says so.
const SET_TRACKER_LINE = `Create a free account to tick the cards you own and see what a set is missing, with the cheapest listing for each. Free, with no card limit.`;
function contextLineFor(next: string): string | undefined {
  const path = next.split(/[?#]/)[0];
  // After a guest checkout (2026-10-20, lib/guest-checkout.ts): payment is done,
  // and signing in with the same email is what unlocks it.
  if (path === "/premium/welcome") return "Payment received. Sign in with the email you paid with (Google, Discord, or a sign-in link we email you) and your Premium is ready.";
  if (CONTEXT_LINES[path]) return CONTEXT_LINES[path];
  if (path === "/portfolio/sets" || path.startsWith("/portfolio/sets/") || path.startsWith("/sets/")) return SET_TRACKER_LINE;
  if (path === "/games" || path.startsWith("/games/") || path === "/riftle") return GAMES_LINE;
  return undefined;
}

export default async function LoginPage({ searchParams }: { searchParams: { next?: string } }) {
  const user = await getCurrentUser();
  // "Safe internal path" is defined once in lib/next-param.ts (the OAuth start
  // route and callback apply the same rule); the fallbacks differ per use:
  // an already-signed-in visitor goes to POST_SIGN_IN_FALLBACK (/dashboard,
  // the same place a sign-in with no destination lands), a Cancel link goes
  // home (an unauthenticated visitor sent to /dashboard would just bounce back
  // here).
  const next = sanitizeNextPath(searchParams.next);
  if (user) redirect(next ?? POST_SIGN_IN_FALLBACK);
  return (
    <div className="mx-auto grid max-w-sm lg:max-w-4xl lg:grid-cols-[1fr_minmax(0,24rem)] lg:gap-6">
      <LoginSlides className="order-2 mb-10 lg:order-1 lg:my-10" />
      <div className="order-1 lg:order-2">
        <AuthForm
          providers={enabledProviders()}
          cancelHref={next ?? "/"}
          next={next ?? undefined}
          contextLine={next ? contextLineFor(next) : undefined}
        />
      </div>
    </div>
  );
}
