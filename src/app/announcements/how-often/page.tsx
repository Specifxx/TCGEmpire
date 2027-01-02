import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { monthlyKey } from "@/lib/marketing-pace";
import { SITE_NAME } from "@/lib/site";

// "Get this once a month instead", linked from the weekly price-drop email. Opening the link changes nothing (mail scanners open links):
// the choice is a plain form POST to /api/announcements/how-often, so it works without JavaScript.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "How often we email you",
  robots: { index: false, follow: false },
};

export default async function HowOftenPage({ searchParams }: { searchParams: { token?: string; saved?: string } }) {
  const token = typeof searchParams.token === "string" ? searchParams.token : "";
  const row = token ? await prisma.announcementOptOut.findUnique({ where: { token }, select: { email: true, optedOutAt: true } }).catch(() => null) : null;
  const monthly = row ? !!(await prisma.counter.findUnique({ where: { key: monthlyKey(row.email) }, select: { key: true } }).catch(() => null)) : false;

  return (
    <div className="mx-auto max-w-md py-12 text-center">
      <div className="card-surface p-8">
        {!row ? (
          <>
            <h1 className="text-xl font-extrabold text-white">Link not recognised</h1>
            <p className="mt-2 text-sm text-slate-400">Open the link from your newest email from us, or reply to that email and we&apos;ll change it by hand.</p>
          </>
        ) : row.optedOutAt ? (
          <>
            <h1 className="text-xl font-extrabold text-white">You&apos;re unsubscribed</h1>
            <p className="mt-2 text-sm text-slate-400">We don&apos;t send you price drops or news, so there is nothing to slow down.</p>
          </>
        ) : (
          <>
            <h1 className="text-xl font-extrabold text-white">{searchParams.saved ? "Saved" : "How often should we write?"}</h1>
            <p className="mt-2 text-sm text-slate-400">
              {monthly ? "You get at most one email a month with price drops and news." : "You get at most one email a week with price drops and news."} Price alerts you set yourself still arrive when a price moves.
            </p>
            <form method="post" action="/api/announcements/how-often" className="mt-6">
              <input type="hidden" name="token" value={token} />
              <input type="hidden" name="every" value={monthly ? "week" : "month"} />
              <button type="submit" className="btn-primary">
                {monthly ? "Go back to once a week" : "Make it once a month"}
              </button>
            </form>
            <p className="mt-4 text-xs">
              <Link href={`/announcements/unsubscribe?token=${encodeURIComponent(token)}`} prefetch={false} className="text-slate-400 underline">
                Or unsubscribe altogether
              </Link>
            </p>
          </>
        )}
        <p className="mt-6 text-sm">
          <Link href="/" className="text-slate-400 underline">
            Back to {SITE_NAME}
          </Link>
        </p>
      </div>
    </div>
  );
}
