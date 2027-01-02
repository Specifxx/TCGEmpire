import { InlineAds } from "@/components/InlineAds";
import type { Metadata } from "next";
import { CHANGES, changeDate } from "@/lib/changelog";
import { pageAlternates, siteOpenGraph } from "@/lib/seo";

// Static and noindex: a list of our own changes is not a search result, and it adds one new URL without touching any other.
export const revalidate = 86400;

export const metadata: Metadata = {
  robots: { index: false, follow: true },
  title: "What's new on RiftCompare",
  description: "Every change shoppers can see on RiftCompare, newest first, and who asked for it.",
  alternates: pageAlternates("/changelog"),
  openGraph: siteOpenGraph({ title: "What's new on RiftCompare", url: "/changelog" }),
};

export default function ChangelogPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-extrabold text-white sm:text-3xl">What&apos;s new on RiftCompare</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-400">
        Every change you can see, newest first. When a visitor asked for it, we say so.
      </p>
      <InlineAds at="top" pageType="changelog" className="mt-4" />
      <ol className="mt-6 space-y-4">
        {CHANGES.map((c, i) => (
          <li key={i} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <time dateTime={c.date} className="text-xs font-bold uppercase tracking-wide text-slate-500">
              {changeDate(c.date)}
            </time>
            <p className="mt-1 text-sm leading-relaxed text-slate-200">{c.what}</p>
            {c.from && <p className="mt-1 text-xs text-slate-400">Asked for by {c.from}</p>}
          </li>
        ))}
      </ol>
      <p className="mt-6 text-sm text-slate-400">
        Something you want changed? <a href="/feedback" className="text-brand-400 hover:underline">Tell us</a>.
      </p>
    </div>
  );
}
