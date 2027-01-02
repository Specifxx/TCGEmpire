import { InlineAds } from "@/components/InlineAds";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { LogoutButton, ResendVerifyButton } from "@/components/ProfileActions";
import { WelcomeChecklist } from "@/components/WelcomeChecklist";
import { HeardAboutUs } from "@/components/HeardAboutUs";
import { getWelcomePicks } from "@/lib/welcome-picks";
import { MyCollection } from "@/components/MyCollection";
import { ReferralLinkCard } from "@/components/ReferralLinkCard";
import { ProfileCard } from "@/components/account/ProfileCard";
import { MemberRewardsCard } from "@/components/MemberRewardsCard";
import { EmailPreferences } from "@/components/account/EmailPreferences";
import { isPremium } from "@/lib/premium";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = { robots: { index: false } }; // auth/utility — never indexed

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/profile");

  const account = await prisma.user.findUnique({ where: { id: user.id }, select: { googleId: true, discordId: true } });

  // Password sign-in was removed; Google and Discord are the only ways in, so a
  // "Password" row here would advertise a method nothing can use. The column is
  // still on the model — see the note in api/auth/oauth/[provider]/callback.
  const methods = [
    { label: "Google", on: !!account?.googleId },
    { label: "Discord", on: !!account?.discordId },
  ];

  return (
    <div className="mx-auto max-w-3xl">
      {/* The profile (owner, 2026-11-30: "the profile needs to be an actual profile"): picture, community name, member since,
          points, badges, and Edit profile for the name and the picture. Replaces the plain name row and the handle card. */}
      <ProfileCard
        displayName={user.displayName}
        email={user.email}
        premium={isPremium(user)}
        photoFallback={user.avatarUrl}
        actions={<LogoutButton />}
      />
      <InlineAds at="top" pageType="profile" className="mt-4" />

      {/* Renders nothing once dismissed, no longer eligible, or all three
          steps are done — see its own comment. */}
      <WelcomeChecklist picks={await getWelcomePicks()} />
      <HeardAboutUs />

      {/* Member rewards (lib/loyalty.ts): points, the daily streak, the level and the day of Premium. */}
      <MemberRewardsCard />

      {/* My Collection — cards the user owns, valued live (separate from wishlist) */}
      <MyCollection />

      {/* Referral link: the invite earns member points (lib/loyalty.ts INVITE), not Premium time. */}
      <ReferralLinkCard url={`${SITE_URL}/?ref=${user.id}`} />

      <EmailPreferences />

      {/* Account & security */}
      <div className="card-surface mt-5 p-5">
        <h2 className="font-bold text-white">Account &amp; security</h2>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-ink-800 pb-3 text-sm">
          <span className="text-slate-400">Email</span>
          {user.emailVerified ? (
            <span className="chip bg-brand-500/15 text-brand-300">✓ Verified</span>
          ) : (
            <span className="flex items-center gap-2">
              <span className="chip bg-gold/15 text-gold">Not confirmed</span>
              <ResendVerifyButton />
            </span>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-slate-400">Sign-in methods</span>
          <span className="flex gap-1.5">
            {methods.map((m) => (
              <span key={m.label} className={`chip ${m.on ? "bg-ink-800 text-slate-200" : "bg-ink-900 text-slate-600"}`}>
                {m.on ? "✓ " : ""}{m.label}
              </span>
            ))}
          </span>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Link more sign-in options any time from the <Link href="/login" className="text-brand-400 hover:underline">sign-in page</Link>.
        </p>
      </div>
    </div>
  );
}
