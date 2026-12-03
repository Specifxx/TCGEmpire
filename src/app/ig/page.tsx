import type { Metadata } from "next";
import { DISCORD_URL, SITE_NAME } from "@/lib/site";
import { igItems, tagged } from "@/lib/instagram-bio";

// The Instagram link-in-bio page (owner, 2026-11-29: "really good ways for us to actually funnel visitors into our
// website"). @riftcompare's daily reel ends on "Link in bio" and its caption names riftcompare.com/ig, so this page
// opens on what the reel was about: today's deals, then the tools. Every link carries
// utm_source=instagram&utm_medium=social&utm_campaign=bio and its own utm_content, so the analytics shows which one
// people tap. No data read, no price on the page (prices live on the pages it links), noindex: it is a menu for one
// profile, not a page for search. Seasonal first link follows lib/season.ts's calendar.
export const revalidate = 21600;

export const metadata: Metadata = {
  title: `${SITE_NAME} on Instagram`,
  description: "Today's Riftbound deals, price checks and tools from RiftCompare.",
  alternates: { canonical: "/ig" },
  robots: { index: false, follow: true },
};

export default function InstagramPage() {
  const day = new Date(Date.now() + 11 * 3600000).toISOString().slice(0, 10);
  const items = igItems(day);
  return (
    <div className="mx-auto max-w-md pb-16 pt-4">
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-400">From our Instagram</p>
        <h1 className="mt-2 text-3xl font-extrabold leading-tight text-white">Every Riftbound store, one price list</h1>
        <p className="mt-2 text-slate-400">We check store prices every day and list the cheapest first. Free, no sign-up.</p>
      </div>
      <ul className="mt-6 grid gap-3">
        {items.map((l) => (
          <li key={l.slot}>
            <a
              href={tagged(l.href, l.slot)}
              className={`flex items-center gap-4 rounded-xl border p-4 transition hover:border-brand-400 ${l.hot ? "border-brand-500 bg-brand-500/10" : "border-slate-800"}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-white">{l.title}</span>
                <span className="block text-sm text-slate-400">{l.what}</span>
              </span>
              <span aria-hidden className="text-slate-500">→</span>
            </a>
          </li>
        ))}
        <li>
          <a href={DISCORD_URL} rel="noopener" className="flex items-center gap-4 rounded-xl border border-slate-800 p-4 transition hover:border-brand-400">
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-white">Join the Discord</span>
              <span className="block text-sm text-slate-400">Restocks, deals and price talk</span>
            </span>
            <span aria-hidden className="text-slate-500">→</span>
          </a>
        </li>
      </ul>
      <p className="mt-8 text-center text-xs text-slate-500">Some store links earn us a commission; it never changes the order.</p>
    </div>
  );
}
