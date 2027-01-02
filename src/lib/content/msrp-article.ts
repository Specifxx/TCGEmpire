import type { Article } from "../articles";
import { storyBars, storyShelf } from "../story";

// "What should this cost?" for every Riftbound product with a published list price. The list prices are lib/msrp.ts's, each with its source there (UVS Games,
// PHD Games, Riot and Asmodee UK); the store prices are the cheapest in-stock price at an independent store on 2 January 2027
// (data/price-history/store-sealed), never a marketplace. Nothing is converted, and a product or market with no published price says so.
export const MSRP_ARTICLES: Article[] = [
  {
    slug: "riftbound-msrp-list-prices",
    category: "guide",
    title: "Riftbound MSRP: What Every Box, Vault and Pack Should Cost",
    seoTitle: "Riftbound MSRP: Booster Box, Vault, Pack & Deck List Prices",
    excerpt:
      "A Riftbound booster box has an MSRP of US$120, a Vault US$34.99 and a pack US$4.99. Every published list price, beside what stores charge.",
    author: "RiftCompare",
    date: "2027-01-02",
    readMins: 8,
    tags: ["sealed", "msrp", "booster box", "prices", "buying"],
    summary: [
      "**Booster box: US$120.** A Riftbound box has 24 packs, and the US list price is the same for every set from Origins to Legacy.",
      "**Booster pack: US$4.99. Vault Bundle: US$34.99. Proving Grounds: US$39.99.** In the UK a pack is £4.99 and a Vault £34.99.",
      "**Radiance and Vendetta sell below list.** On 2 January 2027 a US store had a Radiance box at US$84.95, 29% under MSRP.",
      "**Origins, Spirit Forged and Unleashed sell above it,** by 15% to 25% at the cheapest US store.",
    ],
    faq: [
      {
        q: "What is the MSRP of a Riftbound booster box?",
        a: "US$120 for a display of 24 booster packs, for Origins, Spirit Forged, Unleashed, Vendetta, Radiance and Legacy. In the UK, 24 packs at the £4.99 list price come to £119.76.",
      },
      {
        q: "How much is a Riftbound Vault Bundle?",
        a: "US$34.99 in the US and £34.99 in the UK at list price. It holds six booster packs, runes, foil promo tokens and a storage box.",
      },
      {
        q: "How much is a Riftbound booster pack?",
        a: "US$4.99 in the US and £4.99 in the UK at list price.",
      },
      {
        q: "What is the MSRP of Riftbound Proving Grounds?",
        a: "US$39.99. Riot raised it to US$40 with the reprint in January 2026. The UK list price is £39.99, and the 2nd Edition, due on 19 February 2027, is also listed at US$39.99.",
      },
      {
        q: "Is there an MSRP for a Riftbound booster case?",
        a: "No. The publisher's sheets say a case holds six booster boxes and give no price for it. Six boxes at list price come to US$720.",
      },
    ],
    browseCta: {
      href: "/sealed",
      label: "Compare today's sealed prices →",
      blurb: "Every box, Vault and deck in your own market, with a tick when a store has it at MSRP.",
    },
    story: [
      storyShelf([
        { src: 635368, alt: "Riftbound Origins booster box", href: "/sets/origins" },
        { src: 661934, alt: "Riftbound Spirit Forged booster box", href: "/sets/spiritforged" },
        { src: 678150, alt: "Riftbound Unleashed booster box", href: "/sets/unleashed" },
        { src: 693380, alt: "Riftbound Vendetta booster box", href: "/sets/vendetta" },
        { src: 711365, alt: "Riftbound Radiance booster box", href: "/sets/radiance" },
      ]),
      storyBars("Cheapest in-stock booster box at a US store on 2 January 2027. Pale bar: the US$120 list price.", [
        { label: "Spirit Forged", value: 149.95, show: "US$149.95", before: 120, beforeShow: "US$120 list price", note: "25% over" },
        { label: "Unleashed", value: 139.99, show: "US$139.99", before: 120, beforeShow: "US$120 list price", note: "17% over" },
        { label: "Origins", value: 138.5, show: "US$138.50", before: 120, beforeShow: "US$120 list price", note: "15% over" },
        { label: "Legacy", value: 119.99, show: "US$119.99", before: 120, beforeShow: "US$120 list price", note: "at list, pre-order" },
        { label: "Vendetta", value: 99, show: "US$99.00", before: 120, beforeShow: "US$120 list price", note: "18% under" },
        { label: "Radiance", value: 84.95, show: "US$84.95", before: 120, beforeShow: "US$120 list price", note: "29% under" },
      ]),
    ],
    body: `A Riftbound booster box has a US list price of **US$120**, a Vault Bundle is **US$34.99** and a single pack is **US$4.99**. Those are the numbers to hold a price against. Whether you should pay them is another matter, because two of the sets in shops today sell well below list and three sell above it.

[[story:0]]

This page has every Riftbound list price that somebody has published, and nothing that was worked out from a shop's "was" price. Where no list price exists, we say so.

## Every Riftbound list price

| Product | US MSRP | UK RRP |
| --- | --- | --- |
| Booster pack | US$4.99 | £4.99 |
| Booster box (24 packs), every set so far | US$120 | £119.76* |
| Vault Bundle (Unleashed, Vendetta, Radiance, Legacy) | US$34.99 | £34.99 |
| Proving Grounds | US$39.99 | £39.99 |
| Radiance Showdown Decks: Evelynn vs Seraphine | US$34.99 | not published |
| Gift of the Rift Bundle | US$109 | £99.99 |
| Arcane Box Set | US$69.99 | not published |
| Worlds Bundle 2025 | US$99.99 | not published |
| Worlds 2026 Edition | US$80 | not published |
| K/DA Couture Collection | US$150 | not published |
| T1 Player Bundle | US$70 | not published |
| T1 Signature Edition | US$360 | not published |

*24 packs at the £4.99 list price. The UK distributor lists the pack and not the box. The Legacy box and Vault have a US list price only so far.

We found no published list price for Australia, Canada, Singapore or the eurozone. Stores there set their own, so a page that quotes an Australian MSRP has converted the American one. That is a guess, and it leaves out sales tax, freight and the importer's share.

## Booster boxes against MSRP

The list price of a box has not changed since Origins. What changes is how many shops have one.

[[story:1]]

| Box | US list | Cheapest US store | US stores with stock | Cheapest UK store |
| --- | --- | --- | --- | --- |
| [Origins](/sets/origins) | US$120 | US$138.50 | 39 | £150.00 |
| [Spirit Forged](/sets/spiritforged) | US$120 | US$149.95 | 14 | £89.99 |
| [Unleashed](/sets/unleashed) | US$120 | US$139.99 | 16 | £104.95 |
| [Vendetta](/sets/vendetta) | US$120 | US$99.00 | 39 | £74.99 |
| [Radiance](/sets/radiance) | US$120 | US$84.95 | 60 | £74.99 |
| [Legacy](/sets/legacy), pre-order | US$120 | US$119.99 | 11 | £104.95 |

These are the cheapest in-stock prices at independent stores on 2 January 2027, before shipping, each in the store's own currency. Marketplaces are left out.

Read the stock column next to the price. Sixty US stores have Radiance, and it is the cheapest box. Fourteen have Spirit Forged, and it is the dearest. Origins is the exception: 39 stores have one and it still costs more than list, because it is the first set and people want it for reasons other than opening it.

The UK tells a different story for the same boxes. Spirit Forged is 25% over list in the US and about 25% under it in the UK. If you have seen an American video saying a box is "above MSRP everywhere", check your own market before you believe it.

How those prices got here, week by week, is in [Riftbound box prices in 2026: did waiting pay?](/blog/riftbound-box-prices-2026-did-waiting-pay)

## Booster packs

A pack at list price is US$4.99, a cent under a box's price divided by 24. So a box at MSRP is no cheaper per pack than loose packs at MSRP. The saving appears only when the box is discounted, and boxes are discounted far more often than packs are.

| Pack | Cheapest US store | Against US$4.99 |
| --- | --- | --- |
| Radiance | US$3.95 | 21% under |
| Vendetta | US$4.99 | at list |
| Legacy, pre-order | US$4.99 | at list |
| Origins | US$5.00 | at list |
| Spirit Forged | US$6.00 | 20% over |
| Unleashed | US$6.00 | 20% over |

Take Radiance. Its cheapest box works out at US$3.54 a pack, against US$3.95 for the cheapest loose pack. Shipping on a few loose packs can wipe out any difference, so add it before you decide.

## Vault Bundles

The Vault is six booster packs with runes, foil promo tokens and a storage box. At US$34.99 you pay US$5.83 a pack, or about five dollars more than six loose packs. That is fair if you need the runes, and poor value if you already have them.

| Vault | Cheapest US store | Against US$34.99 | Cheapest UK store |
| --- | --- | --- | --- |
| Radiance | US$27.95 | 20% under | £24.95 |
| Vendetta | US$34.95 | at list | £20.00 |
| Legacy, pre-order | US$34.99 | at list | £33.95 |
| Unleashed | US$50.00 | 43% over | none in stock |

The Unleashed Vault is the one to be careful with. Six US stores still have it and the cheapest asks US$50, which is more than eight dollars a pack. Our comparison of the [Radiance Vault and the booster box](/guides/riftbound-radiance-vault-bundle-vs-booster-box) goes through who should buy which.

## Starter products: Proving Grounds and Showdown Decks

**Proving Grounds is US$39.99.** The price changed with the reprint: Riot said in January 2026 that it "will now be $40 going forward", so an older article that quotes another number is out of date. It has four decks, which makes it about US$10 a player. The cheapest US store had it at US$37.99 on 2 January, and the cheapest UK store at £24.99.

**Proving Grounds 2nd Edition** is due on 19 February 2027 and is also listed at US$39.99. Three US stores were taking orders from US$29.99.

**Radiance Showdown Decks** have the largest gap between list and reality of anything here. The list price is US$34.99 for two complete decks. On 2 January the cheapest US store had them at US$12.99, 63% under, and 53 stores had stock. If you want two people playing tonight, nothing else comes close for the money.

## Collector boxes and drawings

**Gift of the Rift** is US$109 from Riot, and the cheapest US store had it at US$94.99. In the UK it was £119.99 against a list price of £99.99. [What is in it](/blog/riftbound-gift-of-the-rift-bundle) covers the 16 packs and the extras.

The other boxes in this group were sold by Riot itself, the newest of them by a drawing, where only the people picked could pay the list price. So "MSRP" there means what Riot charged, and every price you see now is resale:

- **Worlds 2026 Edition:** US$80 from Riot. The one US store with a copy asks US$240.
- **T1 Player Bundle:** US$70 from Riot. The one US store with a copy asks US$320.
- **Worlds Bundle 2025:** US$99.99 from Riot. From US$597.49 at two US stores.

With one or two sellers, those are asking prices and not a market. Nobody may have paid them. Riot's drawing products come and go, and [our guide to the K/DA and Worlds 2026 boxes](/blog/riftbound-kda-couture-collection-worlds-2026-edition) explains how a drawing works, so that you can get the next one at list.

## Is there an MSRP for a case?

No. The publisher's sheets say that a case is six booster boxes and stop there. Six boxes at list come to US$720, which is a fair yardstick for a case of a new set. For a set that sells under list, use six times the cheapest box instead. A case that costs more than six separate boxes is only worth it if you need it sealed.

## How to use a list price

**For a pre-order, treat MSRP as the ceiling.** Legacy is out on 29 January 2027 and can be ordered at US$119.99, so there is no reason to pay a store US$140 for it. The [Legacy pre-order page](/legacy-preorders) lists who is taking orders.

**For a set that is out and well stocked, treat MSRP as a bad price.** A Radiance box "on sale at MSRP" is US$35 more than it costs elsewhere.

**For a set that has sold through, forget it.** Nobody is obliged to sell an Unleashed box at US$120, and waiting for one that does may take longer than waiting for a reprint. Decide what it is worth to you.

**For a price far under list, look at the shop first.** A new store with one product at half price is the usual shape of a scam. We leave a price out when it is too low to be true, and you should be just as suspicious.

On [the sealed comparison](/sealed) a product gets an "At MSRP" tick when its cheapest in-stock price is no more than 2% over the published list price for your market. Markets with no published price never show one.

## Where the list prices come from

- **US boxes and Vaults:** sell sheets from UVS Games, the game's US publisher, and product pages from PHD Games, a distributor.
- **Proving Grounds, Gift of the Rift, the Worlds and Arcane boxes, and the drawings:** Riot's own announcements.
- **UK packs, Vaults, Proving Grounds and Gift of the Rift:** Asmodee UK, the distributor there.

We read all of them in December 2026. US prices leave out sales tax and UK prices include VAT, which is one more reason not to compare the two by converting. When The Reckoning's price sheet is published ahead of its release on 30 April 2027, we will add it here. Until then its list price is not known, whatever a pre-order page says.
`,
  },
];
