import type { Metadata } from "next";
import Link from "next/link";
import { pageAlternates } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { HubFaq } from "@/components/HubFaq";
import { faqPage, ldJson } from "@/lib/jsonld";
import { PartnerLostLink, PartnerSignup } from "@/components/partners/PartnerSignup";
import { COOKIE_DAYS, HOLD_DAYS, MIN_PAYOUT_CENTS, PARTNER_SITES, SHOPPER_RATE_CENTS, formatAud } from "@/lib/partners/rules";

// THE PARTNER PROGRAMME (owner, 2026-12-17): guide writers, bloggers and creators link to our sites
// with ?via=<code> and are paid for the shoppers they send. Rules in lib/partners/rules.ts. Static
// copy; the form posts to /api/partners/signup.
export const revalidate = 86400;

const TITLE = "Partner Programme: Earn From Your TCG Guides | RiftCompare";
const DESCRIPTION =
  "Write Riftbound, Pokémon, Magic or One Piece guides? Link your readers to live price comparisons on RiftCompare and our sister sites and get paid for every shopper you send. Free to join, PayPal or Wise.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: pageAlternates("/partners"),
  openGraph: { title: TITLE, description: DESCRIPTION, url: `${SITE_URL}/partners` },
};

const FAQ = [
  {
    q: "What counts as a shopper?",
    a: `A reader who clicks your link and then opens at least one store, eBay, TCGplayer or Amazon link on our sites, within ${COOKIE_DAYS} days of your click and in the same browser. Each reader counts once a day. They don't have to buy anything.`,
  },
  {
    q: "Why do you pay per shopper and not a share of each sale?",
    a: "Some of the stores we link to don't allow their commission to be split with other sites. So we pay you from our own revenue, at a fixed rate per shopper that we set from what a shopper earns us on each site. You can see every shopper in your dashboard, the same day.",
  },
  {
    q: "When do I get paid?",
    a: `Shoppers clear after ${HOLD_DAYS} days. Once your cleared balance reaches ${formatAud(MIN_PAYOUT_CENTS)}, press "Request payout" in your dashboard and we pay by PayPal or Wise, usually within 7 days.`,
  },
  {
    q: "Is there a limit?",
    a: "New partners earn up to A$100 a month for their first 60 days, then up to A$500 a month. If you send more than that, write to us and we'll raise it.",
  },
  {
    q: "Which sites can I link to?",
    a: `${PARTNER_SITES.map((s) => `${s.name} (${s.game})`).join(", ")}. Any page works: a card, a booster box, a set or the home page.`,
  },
  {
    q: "Do I need to disclose it?",
    a: 'Yes. Put a short line near the link, such as "affiliate link" or "I earn a small fee if you shop through this". The FTC (US), ACCC (Australia) and ASA (UK) all expect it.',
  },
];

export default function PartnersPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <p className="text-sm font-bold uppercase tracking-wide text-brand-300">Partner programme</p>
      <h1 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">Get paid for the readers your TCG guides send us</h1>
      <p className="mt-3 max-w-2xl text-slate-300">
        You write the guide. We show your readers every store&apos;s live price for the box or card, in their own country. For every reader who goes on to open a store link, we pay you.
      </p>

      <section className="mt-8 grid gap-3 sm:grid-cols-3">
        {[
          ["1. Join", "Free, two minutes. You get a code and a private dashboard."],
          ["2. Link", `Add ?via=yourcode to any link to our sites: in a guide, a price list, a video description or a newsletter.`],
          ["3. Get paid", `We count every shopper you send. Payout by PayPal or Wise from ${formatAud(MIN_PAYOUT_CENTS)}.`],
        ].map(([h, t]) => (
          <div key={h} className="rounded-xl border border-ink-700 p-4">
            <h2 className="font-bold text-white">{h}</h2>
            <p className="mt-1 text-sm text-slate-400">{t}</p>
          </div>
        ))}
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-extrabold text-white">What we pay</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-slate-400">
              <tr>
                <th className="py-2 pr-4">Site</th>
                <th className="py-2 pr-4">Game</th>
                <th className="py-2 pr-4">Per shopper</th>
                <th className="py-2">Per 1,000 shoppers</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800 text-slate-200">
              {PARTNER_SITES.map((s) => (
                <tr key={s.key}>
                  <td className="py-2 pr-4 font-semibold">{s.name}</td>
                  <td className="py-2 pr-4">{s.game}</td>
                  <td className="py-2 pr-4">{formatAud(SHOPPER_RATE_CENTS[s.key])}</td>
                  <td className="py-2">{formatAud(SHOPPER_RATE_CENTS[s.key] * 1000)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-500">Australian dollars. Rates follow what a shopper earns each site and are reviewed monthly; a change never touches shoppers you already sent.</p>
      </section>

      <section className="mt-8 rounded-xl border border-ink-700 p-4">
        <h2 className="font-bold text-white">Why your readers will click</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-300">
          <li>One link shows every store we track for that product, cheapest first, in the reader&apos;s own country and currency.</li>
          <li>Live price cards you can embed in your guide, so your prices never go stale.</li>
          <li>Works alongside your own TCGplayer or Amazon links: nothing to replace.</li>
        </ul>
        <p className="mt-3 text-sm">
          <Link href="/partners/kit" className="font-semibold text-brand-300 underline">
            See the banners, link maker and price cards →
          </Link>
        </p>
      </section>

      <section id="join" className="mt-10">
        <h2 className="mb-4 text-2xl font-extrabold text-white">Join the programme</h2>
        <PartnerSignup />
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-bold text-white">Lost your dashboard link?</h2>
        <div className="mt-2 max-w-md">
          <PartnerLostLink />
        </div>
      </section>

      <section className="mt-10">
        <HubFaq heading="Partner programme questions" faqs={FAQ} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(faqPage(FAQ)) }} />
      </section>

      <p className="mt-8 text-sm text-slate-400">
        Read the full{" "}
        <Link href="/partners/terms" className="underline">
          partner terms
        </Link>
        . Questions: reply to your welcome email, or use our <Link href="/contact" className="underline">contact page</Link>.
      </p>
    </main>
  );
}
