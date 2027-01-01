import { CopyCredit } from "@/components/CopyCredit";
import Link from "next/link";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { LaunchGallery } from "@/components/launch-gallery/LaunchGallery";
import { LegacyPreorderCta } from "@/components/LegacyPreorderCta";
import { RelatedGuides } from "@/components/RelatedGuides";
import { DOMAINS } from "@/lib/constants";
import { guidesForSet } from "@/lib/content/related-guides";
import { faqPage } from "@/lib/jsonld";
import { revealDayLabel } from "@/lib/reveals/legacy";
import { LEGACY_GALLERY_PATH, LEGACY_LEGENDS_GUIDE, legacyGalleryDescription, type LegacyGallery } from "@/lib/reveals/legacy-gallery";
import { LEGACY_SIGNATURES_SLUG, LEGACY_SPOILERS_SLUG } from "@/lib/reveals/legacy-items";
import { LEGACY_SET_CODE, LEGACY_TOTAL_CARDS, isBeforeLegacyRelease, nextLegacyDate } from "@/lib/sets/legacy";
import { SITE_URL } from "@/lib/site";

// "Riftbound legacy card gallery" (2026-12-30, owner). The pictures come first and nothing but the title stands above them;
// everything else a reader may ask is under them. The spoilers post keeps "legacy spoilers" (day by day, with the news), the
// Legends guide keeps "legends leaked" (what each leak does); this page is for LOOKING at all of it. Six cards in, the booster box's own price rows (2027-01-01): Google's visitors came, looked and had nothing to press.

const SWATCHES = Object.fromEntries(Object.values(DOMAINS).map((d) => [d.label, d.color]));

const abs = (src: string) => (src.startsWith("/") ? `${SITE_URL}${src}` : src);

export function LegacyGalleryPage({ gallery }: { gallery: LegacyGallery }) {
  const { cards, official, leaked, newest } = gallery;
  const leaks = cards.filter((c) => c.leaked);
  const faq = [
    {
      q: "How many Riftbound Legacy cards have been revealed?",
      a: `${official} printings have been shown by Riot or on its stage${newest ? `, as of ${revealDayLabel(newest)}` : ""}.${
        leaked ? ` Another ${leaked} have leaked.` : ""
      } The full set has ${LEGACY_TOTAL_CARDS} numbered cards, with Showcase printings on top.`,
    },
    ...(leaked
      ? [
          {
            q: "Are the leaked Riftbound Legacy cards real?",
            a: "Riot has not confirmed them. They are photos of oversized store display cards, and their numbers and domains fit the cards Riot has shown. The cards themselves say the sample may not reflect the final details, so read the text as provisional.",
          },
        ]
      : []),
    {
      q: "When will the rest of the Legacy cards be shown?",
      a: "Riot has an overview article planned for 4 January 2027 and new cards every day from 5 to 16 January. Pre-Rift events run from 22 to 28 January, and Legacy is out on 29 January 2027.",
    },
    {
      q: "Have the pictures been changed?",
      a: "Only cleaned up. Cards photographed at an angle are turned square, and small pictures are enlarged and sharpened. Nothing is redrawn: where a photo cuts a card off, that part stays blank.",
    },
  ];

  const ld = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Riftbound Legacy card gallery",
    description: legacyGalleryDescription(gallery),
    url: `${SITE_URL}${LEGACY_GALLERY_PATH}`,
    isPartOf: { "@id": `${SITE_URL}/#website` },
    publisher: { "@id": `${SITE_URL}/#org` },
    ...(newest ? { dateModified: newest } : {}),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: cards.length,
      itemListElement: cards.map((c, n) => ({
        "@type": "ListItem",
        position: n + 1,
        item: {
          "@type": "ImageObject",
          name: c.leaked ? `${c.name} (leaked, not confirmed)` : c.name,
          contentUrl: abs(c.full ?? c.img!),
          thumbnailUrl: abs(c.img!),
          url: `${SITE_URL}${LEGACY_GALLERY_PATH}#${c.id}`,
          creditText: c.credit,
        },
      })),
    },
  };

  return (
    <div className="flex flex-col gap-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqPage(faq)) }} />

      <header>
        <Breadcrumbs
          trail={[
            { name: "Database", href: "/browse" },
            { name: "Legacy", href: "/sets/legacy" },
            { name: "Card gallery", href: LEGACY_GALLERY_PATH },
          ]}
        />
        <h1 className="text-2xl font-extrabold text-white sm:text-4xl">Riftbound Legacy card gallery{leaked ? ": every reveal and leak" : ""}</h1>
        <p className="mt-2 max-w-3xl text-base leading-relaxed text-slate-300">
          <strong className="text-white">{cards.length} Legacy cards so far:</strong> {official} shown by Riot
          {leaked ? ` and ${leaked} leaked Legends that Riot has not confirmed` : ""}. {nextLegacyDate()}
        </p>
        {isBeforeLegacyRelease() && (
          <p className="text-sm">
            <a href="#legacy-box-prices" className="tap-link font-semibold text-brand-400 underline-offset-2 hover:underline">
              Booster box prices ↓
            </a>
          </p>
        )}
      </header>

      <section aria-label="Legacy cards">
        <LaunchGallery
          cards={cards}
          colourLabel="Domain"
          swatches={SWATCHES}
          altSuffix="Riftbound Legacy card"
          inset={isBeforeLegacyRelease() ? <LegacyPreorderCta placement="top" page={LEGACY_GALLERY_PATH} pageType="gallery" surface="gallery_box_rows" /> : undefined}
        />
      </section>

      <section className="border-y border-ink-700 py-6">
        <h2 className="text-xl font-extrabold text-white">Buy Legacy before 29 January</h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-400">
          Booster boxes, Vault Bundles and Champion Decks at every store we track, cheapest first.
        </p>
        <Link href="/legacy-preorders" className="btn-primary mt-3 inline-flex text-sm">
          Compare Legacy pre-orders
        </Link>
      </section>

      {leaks.length > 0 && (
        <section>
          <h2 className="text-xl font-extrabold text-white">The leaked Legacy Legends, in words</h2>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-400">
            Photos of store display cards spread on {revealDayLabel(leaks[0].date!)}. We read these texts off the photos. Each one
            leaves this list when Riot shows the real card.
          </p>
          <dl className="mt-4 max-w-3xl divide-y divide-ink-800">
            {leaks.map((c) => (
              <div key={c.id} className="py-4">
                <dt className="font-bold text-white">
                  {c.name} <span className="text-sm font-normal text-slate-400">{[c.colours?.join(" and "), c.number].filter(Boolean).join(" · ")}</span>
                </dt>
                <dd className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-300">{c.text}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-sm">
            <Link href={LEGACY_LEGENDS_GUIDE} className="font-semibold text-brand-400 underline-offset-2 hover:underline">
              What each leaked Legend does, and the three still missing
            </Link>
          </p>
        </section>
      )}

      <section>
        <h2 className="text-xl font-extrabold text-white">Questions about the gallery</h2>
        <div className="mt-3 max-w-3xl space-y-4 text-sm leading-relaxed text-slate-400">
          {faq.map((f) => (
            <div key={f.q}>
              <h3 className="font-bold text-slate-200">{f.q}</h3>
              <p className="mt-1">{f.a}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-xl font-extrabold text-white">More on Legacy</h2>
        <ul className="mt-3 grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
          {[
            [`/blog/${LEGACY_SPOILERS_SLUG}`, "Legacy spoilers, day by day"],
            [LEGACY_LEGENDS_GUIDE, "All twelve Legends: shown, leaked, missing"],
            [`/blog/${LEGACY_SIGNATURES_SLUG}`, "Legacy Signature and chase cards"],
            ["/sets/legacy", "Everything about the Legacy set"],
          ].map(([href, label]) => (
            <li key={href}>
              <Link href={href} className="inline-block py-1.5 font-semibold text-brand-400 underline-offset-2 hover:underline">
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <CopyCredit text={`RiftCompare, Riftbound Legacy card gallery: ${SITE_URL}${LEGACY_GALLERY_PATH}`} />

      <RelatedGuides guides={guidesForSet(LEGACY_SET_CODE)} className="card-surface p-5" />

      <p className="text-xs leading-relaxed text-slate-500">
        Card art and text © Riot Games, shown for news and reference under Riot&apos;s fan content terms, each credited to the public
        post, stream or video it came from. If a picture is yours, or you have seen a card we have not,{" "}
        <Link href="/feedback" className="underline underline-offset-2 hover:text-slate-300">tell us</Link>.
      </p>
    </div>
  );
}
