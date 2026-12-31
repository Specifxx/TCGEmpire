// Radiance price posts (owner, 2026-11-12: "create a couple more blog posts ... that target exactly
// what people are searching for right now"). Written from Search Console's 28 days to 12 November:
// price-intent searches ("riftbound radiance card prices", "radiance price guide", "riftbound card
// prices", "kda riftbound price", "radiance signature price") were being answered by the home page,
// /browse or a 17 October table, and "radiance price guide" had risen from 0 to 14 impressions a day.
//
// Every number is computed, never typed from memory: card prices are the cheapest in-stock price per
// printing across the AU, US, UK and SG stores we compare, in US cents, one file per Sydney day
// (data/price-history/cards/<day>.json) joined to data/public/cards.json; sealed prices are the
// 12 November public sealed export (data/public/sealed-listings.json), the cheapest in-stock store
// row and the cheapest marketplace row per market in the store's own currency. No forecast anywhere.
// Keyword map: docs/seo-keyword-map.md rows added the same day.
import type { Article } from "../articles";

const DAY = "2026-11-12";

export const RADIANCE_PRICE_ARTICLES: Article[] = [
  {
    slug: "riftbound-radiance-price-guide",
    category: "blog",
    title: "Riftbound Radiance Price Guide: What Every Card Costs Now",
    seoTitle: "Riftbound Radiance Price Guide: Every Rarity, 12 Nov",
    excerpt:
      "What a Radiance Common, Epic, alternate art, K/DA special and booster box cost three weeks after release, by the cheapest listings on 12 November.",
    author: "RiftCompare",
    date: DAY,
    readMins: 10,
    tags: ["radiance", "prices", "price guide", "kda", "sealed", "price history"],
    shop: [
      { label: "Radiance booster boxes on eBay", query: "Riftbound Radiance booster display" },
      { label: "Radiance Vault Bundles on eBay", query: "Riftbound Radiance vault bundle" },
      { label: "Blade of the Exile on eBay", query: "Riftbound Blade of the Exile" },
    ],
    summary: [
      "**Most of Radiance costs pennies.** On 12 November the median Common was US$0.02, the median Rare US$0.05 and the median Epic US$0.77, by cheapest in-stock listing.",
      "**The dearest playable card is Blade of the Exile 150/167 at US$14,** against US$6.01 for the next. Only 21 cards outside the overnumbered, Signature and K/DA tiers cost more than US$2.",
      "**The five K/DA specials are US$9.90 to US$27.22.** Four fell 24% to 58% since release weekend; Seraphine, Not Alone SP5 rose from US$6.96 to US$9.90.",
      "**A Radiance booster box is now below the US$120 US list price:** US$100.99 at a store, US$102.95 on TCGplayer. UK £99.95, Canada C$149.95, Australia A$190, eurozone €104.94, Singapore S$150.",
      "**The chase cards are a separate market:** every Signature is down a median of 67% from its first listing, in [the Signature price table](/blog/riftbound-radiance-signature-cards).",
    ],
    faq: [
      {
        q: "How much are Riftbound Radiance cards worth?",
        a: "Almost all of them very little. On 12 November 2026 the median Common was US$0.02, the median Rare US$0.05 and the median Epic US$0.77 by cheapest listing. The dearest playable card is Blade of the Exile at US$14; the chase cards run from about US$34 to US$900.",
      },
      {
        q: "What is the most expensive card in Riftbound Radiance?",
        a: "Of the 16 Signatures, Evelynn, Agony's Embrace 175* and Riven, The Exile 173*, at US$900 each on 12 November by cheapest listing. Of cards without a chase printing, Blade of the Exile 150/167 at US$14.",
      },
      {
        q: "How much is a Radiance booster box?",
        a: "From US$100.99 at a US store and US$102.95 on TCGplayer on 12 November, against a US$120 US list price; £99.95 in the UK, C$149.95 in Canada, A$190 in Australia, €104.94 in the eurozone and S$150 in Singapore.",
      },
      {
        q: "What are the K/DA cards worth?",
        a: "The five K/DA special printings (SP1 to SP5) were US$9.90 to US$27.22 on 12 November. Ahri, Confident SP1 was the dearest at US$27.22; Seraphine, Not Alone SP5 the cheapest at US$9.90.",
      },
      {
        q: "Where can I see every Radiance card's price?",
        a: "On the Radiance set page, which lists every card with live prices from the stores RiftCompare tracks, and in the set gallery.",
      },
    ],
    browseCta: {
      href: "/sets/radiance",
      label: "Every Radiance card, with live prices →",
      blurb: "The full Radiance card list compared across every store we track, in your currency.",
    },
    body: `**Most of Riftbound: Radiance costs pennies, a few Epics and alternate arts cost real money, and the chase cards are a separate market.** This is the price guide for the whole set as of 12 November 2026, three weeks after release: what each rarity costs, the dearest cards you can play, the K/DA specials, and what a booster box, Vault Bundle and pack cost in each market we track. Every figure is the cheapest in-stock listing we found for that printing on 12 November, in US dollars for cards and the store's own currency for sealed product.

If you want a single sentence: **a Radiance Common is about two cents, the median Epic is under a dollar, only 21 cards outside the chase tiers are over US$2, and a booster box is now below Riot's US$120 US list price.**

## What a Radiance card costs, by rarity

Radiance's main run is 167 cards, plus alternate arts, overnumbered cards, Signatures and five K/DA specials. For everything that is not an overnumbered card, Signature or special, the cheapest listing on 12 November was:

| Group | Cards priced | Median | Dearest |
|---|---|---|---|
| Common | 54 | US$0.02 | US$0.07 |
| Uncommon | 46 | US$0.05 | US$0.44 |
| Rare | 45 | US$0.05 | US$0.69 |
| Epic | 28 | US$0.77 | US$14.00 |
| Showcase alternate art | 18 | US$2.67 | US$5.50 |

Those are cheapest listings across the AU, US, UK and Singapore stores we track, so a floor of US$0.02 for a Common means a seller somewhere is offering it for that, not that any shop will ship one card for two cents. The practical point is the shape: **Commons, Uncommons and Rares are bulk, the median Epic is 77 cents, and the cards in the main set that cost more than a few dollars are a short list of Epics and the alternate arts.** If you are buying to play, almost the whole set costs less than a booster pack.

## The most expensive Radiance cards you can actually play

These are the dearest non-promo, non-alternate-art, non-overnumbered cards in the set, which is to say the ones that go in a deck:

| Card | Number | Rarity | Cheapest now |
|---|---|---|---|
| [Blade of the Exile](/card/blade-of-the-exile-rad-150-167) | 150/167 | Epic | US$14.00 |
| [Realm of Death](/card/realm-of-death-rad-144-167) | 144/167 | Epic | US$6.01 |
| [The Ball](/card/the-ball-rad-146-167) | 146/167 | Epic | US$5.17 |
| [Neeko, Blending In](/card/neeko-blending-in-rad-167-167) | 167/167 | Epic | US$3.59 |
| [Seraphic Wyvern](/card/seraphic-wyvern-rad-092-167) | 092/167 | Epic | US$2.16 |
| [Hexplosive Minefield](/card/hexplosive-minefield-rad-142-167) | 142/167 | Epic | US$1.99 |
| [Demacian Standard](/card/demacian-standard-rad-156-167) | 156/167 | Epic | US$1.95 |
| [Ntofo Strikes](/card/ntofo-strikes-rad-148-167) | 148/167 | Epic | US$1.85 |
| [Encore](/card/encore-rad-152-167) | 152/167 | Epic | US$1.69 |
| [Dockside Lock-Up](/card/dockside-lock-up-rad-136-167) | 136/167 | Epic | US$1.54 |

**[Blade of the Exile 150/167](/card/blade-of-the-exile-rad-150-167)** is the one that stands apart, at US$14 against US$6 for the next card. It is a three-energy Calm Gear with Equip, it is one of the most-searched cards on this site, and it is the dearest playable Epic by more than double. Every Radiance card, it included, is on [the Radiance set page](/sets/radiance).

Below it the list is flat: nine cards between US$1.54 and US$6.01, which is no more than the price of a pack. [Neeko, Blending In 167/167](/card/neeko-blending-in-rad-167-167) is the one Neutral card on the list; it goes in a deck of any Domain.

## The K/DA specials

The five K/DA special printings, SP1 to SP5, are Radiance's pop-star tier. They are the only cards here that moved in different directions:

| Card | Number | 24 Oct (release weekend) | 12 Nov | Change |
|---|---|---|---|---|
| [Ahri, Confident](/card/ahri-confident-rad-sp1-005) | SP1/005 | US$39.37 | US$27.22 | −31% |
| [Akali, Brash](/card/akali-brash-rad-sp2-005) | SP2/005 | US$23.81 | US$14.61 | −39% |
| [Evelynn, In Control](/card/evelynn-in-control-rad-sp3-005) | SP3/005 | US$36.63 | US$15.56 | −58% |
| [Kai'Sa, Rebel](/card/kai-sa-rebel-rad-sp4-005) | SP4/005 | US$21.82 | US$16.50 | −24% |
| [Seraphine, Not Alone](/card/seraphine-not-alone-rad-sp5-005) | SP5/005 | US$6.96 | US$9.90 | +42% |

Four of the five fell between 24% and 58% from release weekend. **Seraphine, Not Alone SP5 went the other way, from US$6.96 to US$9.90.** It started as the cheapest of the five and is now the only one that has gained, which is a small illustration of how thin these markets are rather than a trend. The story of the five cards, and how they are numbered and pulled, is in **[the K/DA cards post](/blog/riftbound-kda-cards)**. The K/DA Couture Collection, sold through Riot's own store, includes the Packed Amphitheater Battlefield, now US$380 as an unsigned overnumbered card.

## The chase cards: overnumbered and Signature prices

The overnumbered cards (168/167 to 184/167) and the 16 Signatures are the part of Radiance that is not priced like the rest. On 12 November **no Signature has a cheapest listing above US$900, and every one is down from its first listing: a median of 67%.** The unsigned overnumbered cards fell by a median of 61%. Every card, with its price on 20 October, 31 October and 12 November, is in **[the Radiance Signature price table](/blog/riftbound-radiance-signature-cards)**.

## Radiance sealed prices by market

The 12 November sealed export shows these as the cheapest in-stock listing from a store, and the cheapest listing on a marketplace where one exists. US list prices are US$120 for a booster display (24 packs, US$4.99 each) and US$34.99 for a Vault Bundle. No other market has a published list price.

| Market | Booster box, cheapest store | Booster box, cheapest marketplace | Vault Bundle, cheapest store |
|---|---|---|---|
| United States | US$100.99 (Wulf Gaming) | US$102.95 (TCGplayer) | US$29.99 (Gator's Card Den) |
| United Kingdom | £99.95 (Roll N Play) | £89.99 (eBay) | £29.95 (Roll N Play) |
| Canada | C$149.95 (Cartes Léo) | C$161.95 (eBay) | C$44.99 (Desert City Games) |
| Australia | A$190.00 (Team Card Titan) | A$200.00 (eBay) | A$55.00 (Team Card Titan) |
| Eurozone | €104.94 (El Duelista) | €93.00 (Cardmarket) | €30.50 (SpellNexus) |
| Singapore | S$150.00 (1Collectibles) | none | S$70.00 (4elements, listed as a pre-sale) |

**The US box is below list.** A store box at US$100.99 and a TCGplayer listing at US$102.95 are both under the US$120 list price, in a market where the cheapest TCGplayer display was about US$227 in the first days of pre-orders. For where to buy, and which stores to trust, see **[where to buy Radiance](/blog/where-to-buy-riftbound-radiance)**; the live, sorted store list for your market is on **[the Radiance pre-order comparison](/radiance-preorders)**.

**The spread is large between markets.** The same box is US$100.99 in the US and A$190.00 in Australia. Prices are never converted between currencies on RiftCompare for the stores' own rows, so compare within your own market, and use the [markets pages](/au) for the others.

## How to buy Radiance cheaply

- **Buy the set's bulk as a lot, not card by card.** At two to five cents a card, postage is the whole cost. Order Commons, Uncommons and Rares from one store.
- **Spend on the handful of cards your deck plays.** Only 21 cards outside the chase tiers cost over US$2. Blade of the Exile at US$14 is the one real line item.
- **Do not pay opening-week prices for chase cards.** Every chase card on this page is down since the first listings; see the Signature table for how far.
- **Check the number before you compare.** An alternate art (065a/167), an overnumbered card (174/167), a Signature (174\\*/167) and a promo are different cards with different prices, and the K/DA specials are numbered out of 005. A listing that does not name the number is the thing to avoid.
- **A price alert is free** and emails once when a card drops below the price you set. [Set one on a card's page](/alerts).

## Frequently asked questions

**How much are Riftbound Radiance cards worth?** Almost all of them very little: on 12 November the median Common was US$0.02, the median Rare US$0.05 and the median Epic US$0.77. The dearest playable card is Blade of the Exile at US$14. The chase cards, the overnumbered printings and Signatures, run from about US$34 to US$900.

**What is the most expensive card in Riftbound Radiance?** Of the 16 Signatures, Evelynn, Agony's Embrace 175\\* and Riven, The Exile 173\\* at US$900 each on 12 November, by cheapest listing. Of cards you can play without chasing the rare printings, Blade of the Exile 150/167 at US$14.

**How much is a Radiance booster box?** From US$100.99 at a US store and US$102.95 on TCGplayer on 12 November, against a US$120 list price. In the UK from £99.95, in Canada from C$149.95, in Australia from A$190, in the eurozone from €104.94 and in Singapore from S$150.

**What are the K/DA cards worth?** The five K/DA specials were US$9.90 to US$27.22 on 12 November. Ahri, Confident SP1 is the dearest at US$27.22.

**How do I see every Radiance card's price?** [The Radiance set page](/sets/radiance) lists every card with live store prices, and [the gallery](/sets/radiance/gallery) shows them as images.
`,
  },
];
