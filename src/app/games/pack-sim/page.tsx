import type { Metadata } from "next";
import Link from "next/link";
import { setByCode } from "@/lib/constants";
import { SITE_URL } from "@/lib/site";
import { pageAlternates, pageOpenGraph } from "@/lib/seo";
import { LegacyAlertRow } from "@/components/LegacyAlertRow";
import { LegacyPreorderShelf } from "@/components/LegacyPreorderShelf";
import { PackSim } from "@/components/games/PackSim";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { HubFaq } from "@/components/HubFaq";
import { faqPage } from "@/lib/jsonld";
import { openableSets, type OpenableSet } from "@/lib/pack-deal";
import { packPool } from "@/lib/pack-pool";
import { preorderRouteForSet, releaseDateLabel, releaseDayLabel } from "@/lib/release-calendar";
import {
  CARDS_PER_PACK,
  FOIL_UPGRADE_CHANCE,
  lastSetBeforeLegendSlot,
  LEGACY_PACK_SOURCE,
  LEGEND_SLOT_FROM,
  PACK_SLOTS,
  PACK_SLOTS_FROM_LEGACY,
  PACK_SOURCE,
  PACKS_PER_BOX,
  PULL_RATES,
} from "@/lib/pack-composition";

// ~157 chars — long enough to say what it is and what makes it different, short
// enough that Google renders all of it.
const DESC =
  "Open Riftbound booster packs online, free. Real cards, Riot's real 14-card pack structure and published odds, with a live price on every card you pull.";

// Shared pull links carry ?v=<value> so they unfurl with a custom OG card
// ("I pulled $X"), pulling friends in to rip their own. Plain link is unchanged.
export function generateMetadata({ searchParams }: { searchParams?: { v?: string } }): Metadata {
  const base: Metadata = {
    // 53 chars with the " — RiftCompare" template suffix; the previous one
    // rendered at 71 and was truncated in the SERP.
    title: "Riftbound Pack Opening Simulator — Free",
    description: DESC,
    alternates: pageAlternates("/games/pack-sim"),
    openGraph: pageOpenGraph({
      title: "Riftbound Pack Opening Simulator | RiftCompare",
      description: "Rip free virtual Riftbound packs built from real cards, real pack odds and live prices.",
      url: "/games/pack-sim",
    }),
  };
  const v = typeof searchParams?.v === "string" ? searchParams.v.slice(0, 14) : null;
  if (!v) return base;

  const sub = "I ripped a Riftbound pack on RiftCompare — rip yours free";
  const img = `${SITE_URL}/api/og?t=${encodeURIComponent("PACK PULL")}&s=${encodeURIComponent(v)}&l=${encodeURIComponent(
    "of cards"
  )}&b=${encodeURIComponent(sub)}&c=${encodeURIComponent("#f5a524")}`;
  return {
    ...base,
    openGraph: { ...base.openGraph, title: `I pulled ${v} of Riftbound cards`, description: sub, images: [{ url: img, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title: `I pulled ${v}`, description: sub, images: [img] },
  };
}

// The first set with the Legend-or-Battlefield slot, and the last one without it: the pack table's two columns.
const NEW_PACK = setByCode(LEGEND_SLOT_FROM);
const NEW_PACK_NAME = NEW_PACK?.name ?? "Legacy";
const NEW_PACK_DATE = releaseDateLabel(NEW_PACK?.releasedOn);

/** "29 January": a set that can be opened here before it is out is weeks away, so the year only takes room. */
const outOn = (s: OpenableSet): string | null => releaseDayLabel(s.upcomingOn);

// The questions people actually type, answered in the server HTML. Doubles as
// the FAQPage node — one source, so the visible copy and the markup cannot drift.
const faqsFor = (sets: OpenableSet[]) => [
  {
    q: "How many cards are in a Riftbound booster pack?",
    a: `${CARDS_PER_PACK}: seven commons, three uncommons, two rare-or-better slots, one dedicated foil slot and one token or rune slot, plus an informational insert. From ${NEW_PACK_NAME}${NEW_PACK_DATE ? ` (${NEW_PACK_DATE})` : ""} it is six commons and one slot that always holds a Legend or a Battlefield, still ${CARDS_PER_PACK} cards. Both are Riot's own numbers.`,
  },
  {
    q: "What are the Riftbound pull rates?",
    a: "Riot has published four: Epics appear in roughly 1 in 4 packs, alternate arts about 2 per box, over-numbered cards about 1 per 3 boxes, and a signature over-number about 1 in 10 over-numbers, which is roughly 1 per 30 boxes. Rares and Epics are always foil, and the separate foil slot is usually a common or uncommon but can upgrade.",
  },
  {
    q: "Is this pack simulator accurate?",
    a: "The slot structure and the published rates are Riot's, and the cards are the real cards of the set you pick. Three details are ours and are labelled as such on this page: how the slots share the Epics, how often the foil slot upgrades, and how often a Showcase card turns up in a set that has them. Riot has never published any of them, and Edit values lets you use your own.",
  },
  {
    q: "Can I use my own pull rates?",
    a: "Yes. Press Edit values above the box and set how often each rarity turns up, the packs in the box, what you pay and which cards are worth counting. The packs and the average follow your numbers, our box EV calculator opens with the same ones, and one press brings ours back.",
  },
  {
    q: "Does opening a virtual pack cost anything?",
    a: "No. It is free, needs no account, and nothing is bought or sold. It is a simulation of a pack, not a pack: you cannot keep or trade what you pull.",
  },
  {
    q: "Which Riftbound sets can I open?",
    a: `${sets.map((s) => (s.upcomingOn ? `${s.name} (out ${outOn(s)})` : s.name)).join(", ")}: every set sold in booster packs. A new set joins as soon as its full card list is out, and the newest one opens by default.`,
  },
  {
    q: "Are the prices on the pulled cards real?",
    a: "Yes. Every card counts at its TCGplayer US market price, converted into your currency, the same price our box EV calculator uses. A card nobody has priced yet counts as nothing.",
  },
  {
    q: "Is opening real Riftbound booster boxes worth it?",
    a: "Usually not, if your goal is specific cards: the expected value of a box is normally below its price, which is why singles exist. Our box EV calculator prices a full box against every card in it so you can check the maths for the set you are looking at.",
  },
];

export default async function PackSimPage() {
  // NEWEST FIRST — the picker's first entry is the simulator's default, and
  // whoever arrives here wants the pack everyone is talking about. That is the
  // set on shelves now or, once its full card list is out, the one about to
  // land. openableSets() decides from the calendar and the catalogue, so a
  // launch needs no edit here.
  const sets = await openableSets(packPool);
  const current = sets[0];
  const faqs = faqsFor(sets);

  // NO BreadcrumbList here on purpose: <Breadcrumbs> below emits one already,
  // from the same trail it renders. Adding a second described the same hierarchy
  // twice in one document.
  //
  // WebApplication, matching /tools/box-ev — this is a free browser tool, not a
  // VideoGame (no scoring, no play session) and not a SoftwareApplication to
  // install. Same shape as the box-EV node so the two agree.
  const appLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    // @id + graph edges, matching /games and /riftle. Without isPartOf/publisher
    // the node is an island and the site-wide Organization and WebSite signals
    // do not reach it — which would be an odd thing to skip on the one page
    // trying to out-rank a stronger domain.
    "@id": `${SITE_URL}/games/pack-sim#app`,
    isPartOf: { "@id": `${SITE_URL}/#website` },
    publisher: { "@id": `${SITE_URL}/#org` },
    mainEntityOfPage: `${SITE_URL}/games/pack-sim`,
    name: "Riftbound Pack Opening Simulator",
    url: `${SITE_URL}/games/pack-sim`,
    applicationCategory: "GameApplication",
    operatingSystem: "Web",
    browserRequirements: "Requires JavaScript",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description: DESC,
    featureList: [
      `Deals Riot's real ${CARDS_PER_PACK}-card pack structure`,
      "Draws from the real card pool of every released set",
      "Live market price on every card pulled",
      "Published pull rates, with the source cited",
    ],
  };

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([appLd, faqPage(faqs)].filter(Boolean)) }}
      />
      <Breadcrumbs trail={[{ name: "Games", href: "/games" }, { name: "Pack Opening Simulator", href: "/games/pack-sim" }]} />

      {/* The H1 and the paragraph under it are the only copy a crawler sees
          before the (client-rendered) simulator, so they carry the query and the
          answer rather than a bare tool name. */}
      <div className="mx-auto mb-6 max-w-2xl text-center">
        <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
          Riftbound Pack Opening Simulator
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          Open free virtual Riftbound booster packs, with no account and no limit. Each one is dealt to Riot&apos;s
          real {CARDS_PER_PACK}-card structure from the real cards of the set you pick, and every card shows its live
          price, so the total is what that pack would have been worth. Tear them open one by one, and press Edit values to use
          your own pull rates.
          {current?.upcomingOn && (
            <>
              {" "}
              <strong className="text-slate-200">{current.name}</strong> is out {outOn(current)}: its full card list is
              in, so you can open packs already.
            </>
          )}
        </p>
      </div>

      <PackSim
        sets={sets.map((s) => ({
          code: s.code,
          name: s.name,
          slug: s.slug,
          outOn: outOn(s),
          preordersHref: s.upcomingOn ? preorderRouteForSet(s.code) : null,
        }))}
      />

      {/* People come here for Legacy before its packs can be opened (2027-01-01). */}
      <div className="mx-auto mt-4 max-w-2xl">
        <LegacyPreorderShelf page="/games/pack-sim" pageType="pack_sim" />
        <LegacyAlertRow source="pack_sim" className="mt-4" />
      </div>

      {/* ── The content half of the page ────────────────────────────────────
          A simulator is a client-side toy; a crawler sees an empty div. What
          makes this page rank is below: the pack structure and the pull rates,
          sourced and laid out, which is also the thing people link to. */}
      <div className="mx-auto mt-10 max-w-2xl">
        <section>
          <h2 className="text-xl font-extrabold text-white">What&apos;s actually in a Riftbound booster pack?</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            {CARDS_PER_PACK} cards, by Riot&apos;s own breakdown, and that is what this simulator deals. From{" "}
            {NEW_PACK_NAME}
            {NEW_PACK_DATE ? ` (${NEW_PACK_DATE})` : ""}, one Common makes way for a slot that always holds a Legend or a
            Battlefield.
          </p>
          <table className="mt-4 w-full text-left text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th scope="col" className="pb-2 pr-3 align-bottom font-semibold">Slot</th>
                <th scope="col" className="w-24 pb-2 pl-2 text-right align-bottom font-semibold sm:w-32">
                  Origins to {lastSetBeforeLegendSlot()}
                </th>
                <th scope="col" className="w-[4.5rem] pb-2 pl-2 text-right align-bottom font-semibold sm:w-32">
                  From {NEW_PACK_NAME}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800">
              {PACK_SLOTS_FROM_LEGACY.map((s) => (
                <tr key={s.key}>
                  <td className="py-2 pr-3">
                    <span className="block font-semibold text-white">{s.label}</span>
                    <span className="block leading-relaxed text-slate-400">{s.note}</span>
                  </td>
                  <td className="num py-2 pl-2 text-right align-top text-slate-300">
                    {PACK_SLOTS.find((o) => o.key === s.key)?.count ?? 0}
                  </td>
                  <td className="num py-2 pl-2 text-right align-top text-slate-300">{s.count}</td>
                </tr>
              ))}
              <tr>
                <td className="py-2 pr-3">
                  <span className="block font-bold text-white">Total</span>
                  <span className="block text-slate-400">Plus an informational insert.</span>
                </td>
                <td className="num py-2 pl-2 text-right align-top font-bold text-white">{CARDS_PER_PACK}</td>
                <td className="num py-2 pl-2 text-right align-top font-bold text-white">
                  {PACK_SLOTS_FROM_LEGACY.reduce((n, s) => n + s.count, 0)}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="mt-8">
          <h2 className="text-xl font-extrabold text-white">Riftbound pull rates</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Riot has published four rates. Everything else you will read about Riftbound odds is what players have
            counted, which is useful but not the same thing, so it is not in this table. A box is {PACKS_PER_BOX} packs,
            which is how the per-box figures convert.
          </p>
          <table className="mt-4 w-full text-left text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th scope="col" className="pb-2 pr-3 font-semibold">Card</th>
                <th scope="col" className="w-32 pb-2 pl-2 text-right font-semibold sm:w-48">How often</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800">
              {PULL_RATES.map((r) => (
                <tr key={r.key}>
                  <td className="py-2 pr-3">
                    <span className="block font-semibold text-white">{r.label}</span>
                    <span className="block leading-relaxed text-slate-400">{r.note}</span>
                  </td>
                  <td className="num py-2 pl-2 text-right align-top text-slate-300">{r.frequency}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            Sources, both Riot&apos;s:{" "}
            <a href={PACK_SOURCE.url} rel="nofollow noopener" target="_blank" className="text-brand-400 hover:underline">
              &ldquo;{PACK_SOURCE.title}&rdquo;
            </a>{" "}
            ({PACK_SOURCE.author}, {releaseDateLabel(PACK_SOURCE.published)}) for the slots and the rates, and{" "}
            <a href={LEGACY_PACK_SOURCE.url} rel="nofollow noopener" target="_blank" className="text-brand-400 hover:underline">
              &ldquo;{LEGACY_PACK_SOURCE.title}&rdquo;
            </a>{" "}
            (August 2026) for {NEW_PACK_NAME}&apos;s pack, which also confirms the seven Commons in the sets before it.
            Riot gave its rates for Origins and has not published a new table for a later set.
          </p>
        </section>

        <section className="mt-8">
          <h2 className="text-xl font-extrabold text-white">How this simulator deals a pack</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            It fills the slots above from the real cards of the set you picked. Alternate arts, over-numbers and
            signatures come up at the rates in the table, promos are left out, and no card appears twice in one pack.
            Every card then counts at its TCGplayer US market price in your currency, the same price the{" "}
            <Link href="/tools/box-ev" className="text-brand-400 hover:underline">box EV calculator</Link> uses. The average
            here is a little higher than the calculator&apos;s, because the plain foil in each pack counts here too.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            <strong className="text-slate-200">Three numbers here are ours, not Riot&apos;s.</strong> Riot says the foil slot is
            &ldquo;most of the time&rdquo; a common or uncommon, without a number: we upgrade it{" "}
            {Math.round(FOIL_UPGRADE_CHANCE * 100)}% of the time. Riot also says an Epic lands in about 1 in 4 packs, but not
            which slot it comes from: we share that figure between the two rare slots and the upgraded foil, so the pack
            as a whole keeps it and two Epics stay possible. And a Showcase card, in a set that has them, turns up about
            once in three boxes. Any of them can be changed under Edit values.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            One thing is left out rather than guessed: the rune slot deals ordinary runes only. Riot says a special
            alternate-art rune turns up &ldquo;very rarely&rdquo; and gives no number.
          </p>
        </section>

        <section className="mt-8">
          <h2 className="text-xl font-extrabold text-white">Should you open real packs?</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Open a few here and the answer usually arrives on its own: most packs are bulk, which is what the rates above
            predict. If you want one card, buying the single is almost always cheaper than chasing it.
          </p>
          <ul className="mt-3 space-y-1.5 text-sm text-slate-400">
            <li>
              <Link href="/tools/box-ev" className="font-semibold text-brand-300 hover:underline">
                Box EV calculator →
              </Link>{" "}
              prices a full {PACKS_PER_BOX}-pack box against every card in it, chase prints included.
            </li>
            <li>
              <Link href="/sealed" className="font-semibold text-brand-300 hover:underline">
                Sealed prices →
              </Link>{" "}
              what a real box or pack costs right now, across every store we track.
            </li>
            {current && (
              <li>
                <Link href={`/sets/${current.slug}`} className="font-semibold text-brand-300 hover:underline">
                  {current.upcomingOn ? `Every ${current.name} card →` : `Every ${current.name} card, priced →`}
                </Link>{" "}
                {current.upcomingOn ? "with its picture and its first prices." : "if you would rather buy the one you wanted."}
              </li>
            )}
            {/* Named, not lumped into "the rest": Riftle is the site's other
                flagship free tool and shares this page's audience, and a bare
                /games link made it two clicks away from the page most likely to
                send it a visitor. Reciprocates the link /riftle now carries back
                to this page. */}
            <li>
              <Link href="/riftle" className="font-semibold text-brand-300 hover:underline">
                Riftle, the daily Riftbound card puzzle →
              </Link>{" "}
              one mystery card a day, eight guesses, free.
            </li>
            <li>
              <Link href="/games" className="font-semibold text-brand-300 hover:underline">
                More Riftbound games →
              </Link>{" "}
              price guessing, the art quiz and the rest.
            </li>
          </ul>
        </section>

        <HubFaq faqs={faqs} />
      </div>
    </div>
  );
}
