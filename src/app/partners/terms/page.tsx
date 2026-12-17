import type { Metadata } from "next";
import Link from "next/link";
import { pageAlternates } from "@/lib/seo";
import { COOKIE_DAYS, HOLD_DAYS, MIN_PAYOUT_CENTS, NEW_PARTNER_DAYS, NEW_PARTNER_MONTHLY_CAP_CENTS, PARTNER_MONTHLY_CAP_CENTS, PARTNER_SITES, formatAud } from "@/lib/partners/rules";

// The partner programme's terms (2026-12-17). Numbers come from lib/partners/rules.ts so the page and
// the money maths can never disagree. A change to a rule here is a change to the agreement: email
// active partners 30 days ahead (section 9).
export const revalidate = 86400;

export const metadata: Metadata = {
  title: "Partner Programme Terms",
  description: "The terms of the Compare Empire partner programme: how shoppers are counted, what we pay, when, and what is not allowed.",
  alternates: pageAlternates("/partners/terms"),
};

const H = ({ children }: { children: React.ReactNode }) => <h2 className="mt-8 text-lg font-bold text-white">{children}</h2>;
const P = ({ children }: { children: React.ReactNode }) => <p className="mt-2 text-sm leading-relaxed text-slate-300">{children}</p>;
const LI = ({ children }: { children: React.ReactNode }) => <li className="text-sm leading-relaxed text-slate-300">{children}</li>;

export default function PartnerTermsPage() {
  const sites = PARTNER_SITES.map((s) => s.name).join(", ");
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-extrabold text-white">Partner programme terms</h1>
      <p className="mt-2 text-sm text-slate-400">Last updated 17 December 2026. Plain English on purpose. &quot;We&quot; is Compare Empire, which runs {sites}.</p>

      <H>1. Joining</H>
      <P>
        Anyone 18 or over who publishes content about trading card games (a website, blog, newsletter, video channel, social account or community) can join. We may decline or close an
        account at any time, for example when a site has nothing to do with trading cards or breaks these terms.
      </P>

      <H>2. Your link and how shoppers are counted</H>
      <P>
        Your link is any address on our sites with <code>?via=yourcode</code> added. When a reader clicks it, their browser remembers your code for {COOKIE_DAYS} days (the last partner
        link they clicked wins). A <strong>visit</strong> counts once per reader per day after they interact with the page. A <strong>shopper</strong> is a reader we counted as your
        visit who then opens at least one store, eBay, TCGplayer or Amazon link on our sites; each reader counts as a shopper at most once a day. We count with our own systems, our
        numbers are final, and we can only count readers whose browser allows it (some privacy settings and apps stop it).
      </P>

      <H>3. What we pay</H>
      <P>
        A fixed amount per shopper, set per site and shown on the{" "}
        <Link href="/partners" className="underline">
          partner page
        </Link>{" "}
        and in your dashboard, in Australian dollars. We pay from our own revenue; it is not a share of any store&apos;s commission. We review the rates monthly. A new rate applies
        only to shoppers counted after it is published, and we email you before a cut. New partners earn up to {formatAud(NEW_PARTNER_MONTHLY_CAP_CENTS)} a calendar month for their
        first {NEW_PARTNER_DAYS} days, then up to {formatAud(PARTNER_MONTHLY_CAP_CENTS)} a month unless we agree more in writing.
      </P>

      <H>4. Getting paid</H>
      <P>
        Shoppers clear {HOLD_DAYS} days after they are counted. When your cleared balance is {formatAud(MIN_PAYOUT_CENTS)} or more you can request a payout in your dashboard; we pay by
        PayPal or Wise, normally within 7 days. You are responsible for any taxes on what you earn and for keeping your payout details correct. Fees your payment provider charges you
        are yours. If we find that shoppers were counted in breach of these terms, we may reduce or withhold the amounts for them, including from a later payout.
      </P>

      <H>5. Disclosure</H>
      <P>
        You must tell your readers that you may earn from the link, clearly and next to it (for example &quot;affiliate link&quot; or &quot;I earn a small fee if you shop through
        this&quot;), as the US FTC Endorsement Guides, the Australian Consumer Law (ACCC) and the UK CAP Code require. In video, say it and put it in the description. On social posts use
        #ad or the platform&apos;s paid-partnership label.
      </P>

      <H>6. Not allowed</H>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <LI>Clicking your own link, or having friends, family or people you pay click it or shop through it (self-referral).</LI>
        <LI>Offering readers money, points, prizes, giveaway entries, cashback or anything else for clicking your link, opening a store link or buying (incentivised clicks).</LI>
        <LI>Bots, scripts, click farms, hidden or auto-loading links, iframes, pop-ups or pop-unders, automatic redirects, or anything that sets your code without a real click.</LI>
        <LI>
          Paid search ads on our names or misspellings of them ({sites}, Compare Empire), or on eBay, Amazon or TCGplayer trademarks. Other paid traffic (ads, bought clicks or
          views) to your link needs our written OK first.
        </LI>
        <LI>Spam: unsolicited email or messages, comment or forum spam, or posting the link where the community&apos;s rules forbid it.</LI>
        <LI>Saying or implying you are us, that we are official or endorsed by a game publisher or store, or promising prices, stock or savings we don&apos;t show.</LI>
        <LI>Using the link on sites with illegal, hateful, adult or pirated content, or content aimed at children under 13.</LI>
        <LI>Using our name, logos or screenshots in a way that could confuse readers about who you are. Our banners and price cards in the kit are fine.</LI>
      </ul>
      <P>Breaking these rules can close your account and cancel unpaid earnings.</P>

      <H>7. Your content and ours</H>
      <P>
        You own your content and are responsible for it. You may use the banners, price cards and screenshots of our pages from the partner kit to promote our sites while you are a
        partner, without changing what they say. We may name you as a partner (by your site or channel name) unless you ask us not to.
      </P>

      <H>8. Privacy</H>
      <P>
        We store your name, email, site and payout details to run your account and pay you, and use your email only for the programme. We never get readers&apos; personal details from
        you: a visit is recognised by a one-way, salted hash of the reader&apos;s IP address, kept for about {COOKIE_DAYS + 5} days and never shared.
      </P>

      <H>9. Changes, ending and liability</H>
      <P>
        We may change these terms or end the programme with 30 days&apos; notice by email; we pay cleared earnings above the minimum when it ends. You can leave at any time by emailing
        us; earnings already cleared are paid if they reach the minimum. The programme is provided as is; to the extent the law allows, our total liability to you is limited to the
        amount we owe you under these terms. Nothing here creates a partnership, agency or employment. These terms are governed by the laws of New South Wales, Australia.
      </P>
    </main>
  );
}
