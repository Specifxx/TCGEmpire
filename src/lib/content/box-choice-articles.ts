// Which-box posts (owner, 2026-12-17: "add a couple more guides and blog posts on all of our websites ... make the
// thumbnails really nice"). Two buyer questions in the shape that has earned search traffic across the network
// ("A vs B", "the cheapest way to"), not another "<set> booster box price" page.
//
// Every price is the cheapest IN-STOCK store row per market in the 17 December 2026 public sealed export
// (data/public/sealed-listings.json, generated 02:05 UTC), in the store's own currency, with eBay, TCGplayer,
// Cardmarket and Amazon rows left out so a marketplace never stands in as "the cheapest store". Store counts are the
// number of stores with that product in stock in that market the same day. Contents and US MSRPs come from the
// distributor listings: Radiance from src/lib/sets/radiance.ts (UVS retailer sheet, PHD Games 15 Jun 2026), Vendetta
// from PHD Games' "Riftbound TCG: Vendetta — UVS Games" (12 Mar 2026). No pull rate, expected value or forecast is
// given here; the EV guide and the pull-rate post do that work.
import type { Article } from "../articles";

const DAY = "2026-12-17";

export const BOX_CHOICE_ARTICLES: Article[] = [
  {
    slug: "riftbound-radiance-vs-vendetta-booster-box",
    category: "guide",
    title: "Riftbound Radiance vs Vendetta Booster Box: Which One to Buy Now",
    seoTitle: "Radiance vs Vendetta Booster Box: Which to Buy (Dec 2026)",
    excerpt:
      "Radiance boxes now cost less than Vendetta: US$84.95 vs US$102.99 at US stores on 17 December. Price per pack, what's inside each, and which suits you.",
    author: "RiftCompare",
    date: DAY,
    readMins: 8,
    tags: ["radiance", "vendetta", "booster box", "sealed", "buying guide", "prices"],
    hero: {
      // Real Radiance card art (owner, 2026-12-17: thumbnails show the actual cards); the price card stays the og:image.
      src: "/blog/riftbound-radiance-seraphine-signature.jpg",
      alt: "Radiance cards: Seraphine's Starry-Eyed Songstress Signature Legend with Kayn, Yone and Aphelios, from the Riftbound set whose booster box now costs less than Vendetta's",
    },
    ogImage: "/blog/riftbound-radiance-vs-vendetta-booster-box.jpg",
    shop: [
      { label: "Radiance booster boxes on eBay", query: "riftbound radiance booster display" },
      { label: "Vendetta booster boxes on eBay", query: "riftbound vendetta booster display" },
    ],
    summary: [
      "**Radiance is the cheaper box today.** On 17 December the cheapest US store had a Radiance booster display at **US$84.95** and a Vendetta display at **US$102.99**, both 24 packs.",
      "**That is US$3.54 a pack for Radiance and US$4.29 for Vendetta,** against a US$120 MSRP (US$5.00 a pack) for each.",
      "**The gap holds in most markets:** £75.00 vs £79.99 in the UK, C$119.99 vs C$145.00 in Canada, €96.90 vs €120.00 in the eurozone. In Australia both start at A$174.95.",
      "**Buy Radiance** for the newer card pool and the lower price. **Buy Vendetta** if you are completing that set or want its Empower, Flow and Burn cards for a deck.",
    ],
    faq: [
      {
        q: "Is a Radiance or a Vendetta booster box cheaper?",
        a: "Radiance, in most markets. On 17 December 2026 the cheapest in-stock US store price was US$84.95 for a Radiance booster display and US$102.99 for a Vendetta one. Radiance was also cheaper in the UK, Canada and the eurozone; in Australia both started at A$174.95.",
      },
      {
        q: "How many packs are in a Riftbound booster box?",
        a: "24. Radiance and Vendetta booster displays both hold 24 packs of 14 cards. A case holds six displays.",
      },
      {
        q: "What is the MSRP of a Radiance or Vendetta booster box?",
        a: "US$120 for a 24-pack display, by the US distributor listings. In the UK the distributor, Asmodee UK, gives an RRP of £4.99 a pack, £119.76 for 24. No list price is published for other markets. Both boxes sell well under MSRP at US stores now.",
      },
      {
        q: "Are Radiance and Vendetta packs the same?",
        a: "The layout is the same: 14 cards, with 7 commons, 3 uncommons, 2 foil slots of rare or better, 1 foil of any rarity and a token or rune slot. The cards in them are different, and so are the chase cards each set is known for.",
      },
      {
        q: "Should I buy the box or singles?",
        a: "If you want particular cards for a deck, singles are almost always cheaper than opening for them. A box suits someone who enjoys opening, wants a broad pool of commons and uncommons, or is playing a sealed night with friends.",
      },
    ],
    browseCta: {
      href: "/sealed",
      label: "Compare every booster box →",
      blurb: "Every Riftbound booster box, bundle and deck at every store we track in your market, cheapest first, in your currency.",
    },
    body: `Two Riftbound booster boxes are on most store shelves this December: **Radiance**, the fifth set, out on 23 October, and **Vendetta**, the fourth, out on 31 July. They cost the same at MSRP. They do not cost the same today, and that changes which one most people should buy.

This guide compares the two on price, price per pack, what is in the box and who each one is for. Every price is the cheapest **in-stock store** listing we track in that market on **17 December 2026**, in the store's own currency, with marketplaces left out. Prices move daily: the [Radiance box page](/sealed/rad-booster-box) and the [Vendetta box page](/sealed/ven-booster-box) show today's numbers at every store.

## The short answer

Radiance is the better buy for most people right now. It is the newer set, it is the cheaper box in every market below except Australia, where the two are level, and it works out at **US$3.54 a pack** in the US against **US$4.29** for Vendetta. Vendetta makes sense if you are finishing that set, playing a deck built around its cards, or find it at a store that has discounted it below Radiance.

## Price today, market by market

| Market | Radiance booster box | Vendetta booster box | Cheaper |
| --- | --- | --- | --- |
| **US** | **US$84.95** (Galactic Toys & Collectibles, 59 stores in stock) | US$102.99 (Wulf Gaming, 43 stores) | Radiance by US$18.04 |
| **UK** | **£75.00** (Roll N Play, 10 stores) | £79.99 (Impact League TCG, 10 stores) | Radiance by £4.99 |
| **Canada** | **C$119.99** (Abyss Game Store, 46 stores) | C$145.00 (Mad Merchant, 57 stores) | Radiance by C$25.01 |
| **Eurozone** | **€96.90** (SpellNexus, 27 stores) | €120.00 (Skupi sve, 11 stores) | Radiance by €23.10 |
| **Australia** | A$174.95 (Grand J Games, 11 stores) | A$174.95 (Grand J Games, 17 stores) | Level |

Both boxes are widely stocked: 59 US stores had Radiance in stock and 43 had Vendetta on the day. That matters more than it sounds. With dozens of stores competing, the cheapest price is a real price you can buy at, not a single odd listing.

The US$120 MSRP is the US distributor's list price for a 24-pack display of either set. Radiance at US$84.95 is about 29% under it; Vendetta at US$102.99 about 14% under. No official price has been published for the UK, Canada, Australia or the eurozone, so the table compares the two sets with each other there, not with a list price.

## Price per pack

Both displays hold **24 packs of 14 cards**, so the per-pack price is the box price divided by 24.

| | Radiance | Vendetta |
| --- | --- | --- |
| Cheapest US box | US$84.95 | US$102.99 |
| Per pack, in a box | **US$3.54** | US$4.29 |
| Cheapest single US pack | US$3.95 | US$4.95 |
| MSRP per pack, in a box | US$5.00 | US$5.00 |

A Radiance box is the cheapest way to buy Radiance packs in the US today, a little under the cheapest loose pack (US$3.95). The same is true of Vendetta (US$4.29 a pack in the box against US$4.95 loose). If you want more than about 20 packs of either set, the box is the better deal; for a handful, loose packs cost about the same per pack and let you stop when you like. Our [Radiance Vault Bundle vs box vs packs guide](/guides/riftbound-radiance-vault-bundle-vs-booster-box) runs that comparison for every Radiance product.

## What is in each box

The boxes are built the same way. Each pack has 14 cards: 7 commons, 3 uncommons, 2 foil slots of rare or better, 1 foil of any rarity and a token or rune slot, by the distributor's product sheet. What differs is the card pool.

**Radiance (Set 5, 23 October 2026).** 167 numbered cards with Showcase printings above them, and nine champion Legends: Seraphine, Evelynn, Ekko, Ziggs, Jarvan IV, Orianna, Mordekaiser, K'Sante and Riven. It carries the K/DA and HEARTSTEEL Showcase prints and the Signature cards that made headlines at launch. [What's in the Radiance set](/guides/whats-in-the-riftbound-radiance-set) goes through it card by card, and [Radiance chase cards](/blog/riftbound-radiance-chase-cards) covers the prints people open boxes for.

**Vendetta (Set 4, 31 July 2026).** 166 numbered cards. It introduced three mechanics that still shape decks: **Empower**, **Flow** and **Burn**. It was also the first Riftbound set to launch worldwide in English and Simplified Chinese at the same time. [Vendetta's Overnumbers guide](/guides/riftbound-vendetta-overnumbers-explained) lists the cards that hold value, and [Empower explained](/guides/riftbound-empower-explained) covers the mechanic most players meet first.

Neither box guarantees a particular chase card. We do not give odds or expected value here; if you want the numbers on whether a box is worth opening for its cards, the [booster box EV guide](/guides/riftbound-booster-box-ev-worth-ripping-or-buying-singles) works it out from current single prices.

## Which one should you buy?

**You are new to Riftbound and want a box to open.** Radiance. It is cheaper, newer and the cards in it are the ones you will see most at your local game store this season. If you have never played, a Showdown Decks box (two ready-built decks, from US$12.99 at a US store on 17 December) is a cheaper first step than any booster box; [the beginner's guide](/guides/riftbound-for-beginners) explains why.

**You play and want cards for a deck.** Probably neither. Buying the singles you need is almost always cheaper than opening packs for them, and the [deck builder](/deck) prices a list at every store we track in your market. Open a box for the fun of it, not to build a specific deck.

**You collect a set.** Buy the set you are completing. If that is Vendetta, now is a reasonable time: the box is under MSRP in the US, Canada and the eurozone, and stores have plenty of stock. Sets do not stay on shelves for ever; Origins boxes, the launch set, now start around US$148 at US stores.

**You want a box for a sealed night or draft with friends.** Radiance. Everyone gets the newer pool, and four players can share a box for six packs each.

**You are buying a gift.** Radiance, for the price and because it is the set people are talking about. Check the store's delivery date before you order this close to Christmas.

## Watch out for

- **The cheapest price is the cheapest in-stock store, before postage.** On a box, a store with free shipping can beat a cheaper store with a US$15 delivery fee. Check the delivered price at checkout.
- **Display, box, booster box.** Stores use all three names for the same 24-pack product. A "case" is six displays. A "bundle" or "Vault" is a different, six-pack product.
- **Language.** Our prices are for English product. A Simplified Chinese Vendetta display is a different product and is not in these numbers.
- **Marketplace listings.** eBay and TCGplayer listings can be cheaper on a given day, and some are perfectly good. We left them out of the tables above so that the comparison is store against store, and because a marketplace listing is one seller's stock rather than a shelf price.

## Box or case?

A case is six displays, and you might expect it to be the cheapest way to buy six boxes. On 17 December it was not, for either set. The only US store with a Radiance case in stock listed it at **US$1,069.99**, about US$178 a box, while six single boxes at the cheapest store would cost US$509.70. The one Vendetta case in stock was **US$849.99**, about US$142 a box, against US$617.94 for six boxes at the cheapest store. With so many stores selling single displays under MSRP, buying boxes one at a time (or several from one store to save on postage) is the better deal for now. That can change when a set sells through, so check the case price on the day before you dismiss it.

## Buying more than one box

If you want two or three boxes, buy them from the same store where you can: postage is usually charged per order, not per box, so one order of three often costs less than three cheaper single orders. The [Best Basket](/tools/best-basket) tool does this sum for singles; for sealed, compare the delivered total at checkout. Check that the store sends sealed displays in an outer box, not with a label stuck to the shrink wrap, if you care about the box's condition.

## What about Legacy?

Legacy, the sixth set, is due on 29 January 2027. If you would rather wait for the newest set, [Legacy pre-orders](/legacy-preorders) shows its box prices at every store taking orders. Recent sets have launched above MSRP on marketplaces and settled under it at stores within a few weeks, which is part of why Radiance is so cheap now. That is a pattern from the last two launches, not a promise about the next one.

## How we compared

The prices come from the public sealed data RiftCompare publishes every day, the same data behind every sealed product page. For each set, product and market we took the cheapest in-stock store listing on 17 December 2026 and counted how many stores had it in stock. eBay, TCGplayer, Cardmarket and Amazon rows were left out. Contents and US MSRPs are the distributor's (Radiance: UVS retailer sheet and PHD Games, June 2026; Vendetta: PHD Games, March 2026). Per-pack figures are the box price divided by 24, rounded to the cent.

Prices change every day. Open the [Radiance](/sealed/rad-booster-box) or [Vendetta](/sealed/ven-booster-box) box page for today's cheapest store in your market.`,
  },
  {
    slug: "riftbound-radiance-vault-bundle-vs-booster-box",
    category: "guide",
    title: "Radiance Vault Bundle vs Booster Box vs Packs: The Cheapest Way to Open Radiance",
    seoTitle: "Radiance Vault Bundle vs Booster Box: Cheapest Way to Buy",
    excerpt:
      "Radiance per pack on 17 December: box US$3.54, loose pack US$3.95, Vault Bundle US$4.33, Showdown Decks from US$12.99. Which product fits what you want.",
    author: "RiftCompare",
    date: DAY,
    readMins: 8,
    tags: ["radiance", "vault bundle", "booster box", "showdown decks", "sealed", "buying guide", "prices"],
    hero: {
      src: "https://cmsassets.rgpub.io/sanity/images/dsfx7636/game_data_live/8cec0480427b3646cb48cb2e3fe3a02b629f7aeb-744x1039.png?accountingTag=RB",
      alt: "Riven, The Exile — the over-numbered Showcase Legend from the Riftbound Radiance set, whose Vault Bundle, booster box and packs this guide compares",
    },
    ogImage: "/blog/riftbound-radiance-vault-bundle-vs-booster-box.jpg",
    shop: [
      { label: "Radiance Vault Bundle on eBay", query: "riftbound radiance vault bundle" },
      { label: "Radiance booster boxes on eBay", query: "riftbound radiance booster display" },
    ],
    summary: [
      "**The booster box is the cheapest way to open Radiance:** US$84.95 for 24 packs at a US store on 17 December, **US$3.54 a pack**.",
      "**Loose packs are close behind** at US$3.95. **The Vault Bundle** (six packs plus 36 runes, three foil tokens and a storage box) is US$25.99, **US$4.33 a pack** before you count the extras.",
      "**Showdown Decks are the bargain for new players:** two ready-to-play decks and two packs from **US$12.99**, against a US$34.99 MSRP.",
      "**Pick by what you want:** a box for the most packs, the Vault for a gift or a first set of runes, Showdown Decks to learn the game with a friend, loose packs for a stocking.",
    ],
    faq: [
      {
        q: "What is in the Radiance Vault Bundle?",
        a: "Six Radiance booster packs, 36 basic runes, three foil promo tokens, a storage box and two dividers, by the UVS retailer sheet. Many stores call it the \"Radiance Vault\". The US MSRP is US$34.99.",
      },
      {
        q: "Is the Vault Bundle or the booster box better value?",
        a: "Per pack, the box. On 17 December 2026 the cheapest US store box was US$84.95 for 24 packs (US$3.54 a pack) and the cheapest Vault Bundle US$25.99 for six packs (US$4.33 a pack). The Vault's runes, tokens and storage box are the difference, and are worth it if you need runes.",
      },
      {
        q: "What is the cheapest way to buy Radiance packs?",
        a: "A booster box, at US$3.54 a pack at the cheapest US store on 17 December 2026. The cheapest loose pack was US$3.95, so for a few packs buying them singly costs only a little more.",
      },
      {
        q: "What is in the Radiance Showdown Decks?",
        a: "Two 56-card preconstructed champion decks (Seraphine and Evelynn), two booster packs, two playmats, two deck boxes and a rulebook, at a US$34.99 MSRP. The cheapest US store had it at US$12.99 on 17 December 2026.",
      },
      {
        q: "Do I need runes to play Riftbound?",
        a: "Yes. A Riftbound deck uses a rune deck alongside the main deck. Showdown Decks and Champion Decks come with what they need to play; the Vault Bundle's 36 runes are useful when you build your own decks from booster cards.",
      },
    ],
    browseCta: {
      href: "/sealed",
      label: "Compare every Radiance product →",
      blurb: "Booster boxes, Vault Bundles, Showdown Decks and packs at every store we track in your market, cheapest first, in your currency.",
    },
    body: `Radiance comes in four products most people choose between: the **booster box** (a 24-pack display), loose **booster packs**, the **Vault Bundle** and the **Showdown Decks**. They are built for different buyers, and since launch their prices have moved apart. This guide puts them side by side so you can pick the one that fits what you actually want to do.

Every price is the cheapest **in-stock store** listing we track on **17 December 2026**, in the store's own currency, with eBay, TCGplayer, Cardmarket and Amazon left out. Each product has its own page with today's price at every store: [booster box](/sealed/rad-booster-box), [booster pack](/sealed/rad-booster-pack), [Vault Bundle](/sealed/rad-bundle) and [Showdown Decks](/sealed/rad-showdown-decks).

## The short answer

- **Most packs for the money:** the booster box, at **US$3.54 a pack**.
- **A few packs, a stocking filler:** loose packs at **US$3.95** each.
- **A gift, or you need runes:** the Vault Bundle at **US$25.99**.
- **Learning the game, or playing with a friend:** Showdown Decks from **US$12.99**.

## What each product holds

These are the contents and US MSRPs from the distributor's listings. In the UK the distributor, Asmodee UK, gives an RRP of £4.99 a pack and £34.99 for the Vault; no list price is published for other markets.

| Product | What's inside | US MSRP |
| --- | --- | --- |
| **Booster box (display)** | 24 booster packs of 14 cards | US$120 |
| **Booster pack** | 14 cards | US$4.99 |
| **Vault Bundle** | 6 booster packs, 36 basic runes, 3 foil promo tokens, a storage box and 2 dividers | US$34.99 |
| **Showdown Decks: Seraphine vs. Evelynn** | 2 preconstructed 56-card champion decks, 2 booster packs, 2 playmats, 2 deck boxes, a rulebook | US$34.99 |

Every pack is the same whichever product it comes in: 7 commons, 3 uncommons, 2 foil slots of rare or better, 1 foil of any rarity and a token or rune slot.

## Price per pack today (US)

| Product | Cheapest US store | Packs | Per pack | Stores in stock |
| --- | --- | --- | --- | --- |
| **Booster box** | US$84.95 | 24 | **US$3.54** | 59 |
| **Booster pack** | US$3.95 | 1 | US$3.95 | 33 |
| **Vault Bundle** | US$25.99 | 6 | US$4.33 | 43 |
| **Showdown Decks** | US$12.99 | 2 | n/a (two decks) | 60 |

The box wins on packs alone, and by more than it did at launch: a display has fallen to about 29% under its US$120 MSRP. Loose packs are only 41 cents dearer each, which makes them sensible when you want a handful. The Vault Bundle costs more per pack, but you are paying for the 36 runes, three foil tokens and the storage box as well. Showdown Decks are not really a pack product: at US$12.99 the two decks are the attraction and the two packs are a bonus.

## The same comparison in other markets

| Market | Booster box | Loose pack | Vault Bundle | Showdown Decks |
| --- | --- | --- | --- | --- |
| **UK** | £75.00 (£3.13 a pack) | £3.99 | £24.95 (£4.16 a pack) | £18.00 |
| **Canada** | C$119.99 (C$5.00 a pack) | C$5.99 | C$39.95 (C$6.66 a pack) | C$25.00 |
| **Eurozone** | €96.90 (€4.04 a pack) | €4.95 | €27.50 (€4.58 a pack) | €19.99 |
| **Australia** | A$174.95 (A$7.29 a pack) | A$9.99 | A$50.00 (A$8.33 a pack) | A$44.99 |

The order is the same everywhere: the box is cheapest per pack, then loose packs, then the Vault Bundle. Australia has the biggest gap between a box and a loose pack (A$7.29 against A$9.99), so a box is the clearer win there if you want more than a few packs.

## Which one is right for you?

### The booster box: you want to open a lot

If you enjoy opening, want a deep pool of commons and uncommons to build from, or are splitting packs with friends, the box is the one. Four players can share a box for six packs each, which is the usual way to run a sealed night. It is also the product people open for chase cards, though nothing in it is guaranteed. We do not give odds or expected value in this guide; [are booster boxes worth opening](/guides/riftbound-booster-box-ev-worth-ripping-or-buying-singles) does that maths from today's single prices, and [Radiance chase cards](/blog/riftbound-radiance-chase-cards) lists the prints people hope for.

### Loose packs: a few at a time

A pack is a good stocking filler and an easy way to try a set without committing to a box. At US$3.95, the cheapest loose Radiance pack is under its US$4.99 MSRP. Buy from a store with plenty of stock: a pack bought singly from a store's counter box is the same pack as one from a sealed display.

### The Vault Bundle: a gift, or your first runes

The Vault is the best-looking product of the four and the one most people buy as a present. The six packs cost a little more than in a box, but you also get **36 basic runes** (enough for your own rune decks), three foil promo tokens and a storage box with dividers, which is where many players keep their collection. If you already have runes and a box, skip it and buy packs.

### Showdown Decks: learning to play

If you or the person you are buying for has never played, this is where to start. Two ready-built decks, Seraphine against Evelynn, mean two people can play straight out of the box, with playmats and a rulebook included. At **US$12.99** against a US$34.99 MSRP, it is the cheapest complete way into Riftbound we can find at a store today. The Vendetta Showdown Decks (Zed vs. Shen) are cheaper still at US$10.00, if you do not mind the older set. [Riftbound for beginners](/guides/riftbound-for-beginners) covers the first few games.

## How many packs do you need?

It depends on what you are doing with them, and it is worth deciding before you choose a product.

- **Just to see what the set is like:** three to six packs. A few loose packs or a Vault Bundle covers it.
- **A sealed game night:** six packs a player is the usual amount. Four players share one booster box exactly; two players can split a box and keep the rest, or buy a Vault Bundle each.
- **A wide pool to build decks from:** a box or more. Commons and uncommons come in every pack, so a box gives you several copies of most of them, which single packs never will.
- **One particular card:** none. Buy the single. Opening packs for a named card costs far more than buying it, almost every time.

## Buying for two people

If you are buying for two players who want to learn together, the Showdown Decks box is built for it: both decks are tuned to play against each other, and each player gets a playmat and a deck box. Add a Vault Bundle later if they want to open packs and build their own decks; its 36 runes are enough to make a few rune decks of their own.

## Mistakes to avoid

- **Paying over MSRP for a Vault or Showdown Decks.** Both are well under US$34.99 at US stores today. A marketplace listing at or above MSRP is not a bargain.
- **Comparing a box and a bundle by sticker price.** A US$25.99 Vault is not "cheaper" than an US$84.95 box: it has a quarter of the packs.
- **Forgetting postage.** On a single pack or a Showdown Decks box, delivery can be a big share of the price. A local store or one with free shipping over a threshold can come out ahead.
- **Buying packs to finish a deck.** If you need particular cards, buy the singles. The [deck builder](/deck) prices a whole list at every store we track.

## What about Vendetta?

Vendetta's products have the same shapes. On 17 December the cheapest US store had a Vendetta box at US$102.99 (US$4.29 a pack), a Vault Bundle at US$33.99 and loose packs at US$4.95, so Radiance is the cheaper set to open in every product except Showdown Decks. [Radiance vs Vendetta booster box](/guides/riftbound-radiance-vs-vendetta-booster-box) compares the two boxes market by market. If you play Vendetta's Empower, Flow or Burn cards, its packs are still easy to find at dozens of stores, so there is no rush to buy them before they disappear.

## How we compared

For each Radiance product and market we took the cheapest in-stock store listing in RiftCompare's public sealed data on 17 December 2026 and counted the stores that had it in stock, leaving out eBay, TCGplayer, Cardmarket and Amazon. Contents and US MSRPs are from the UVS retailer sheet and PHD Games' distributor listing (June 2026). Per-pack figures are the price divided by the number of packs, rounded to the cent; the Vault and Showdown prices include their extras, which we do not try to value.

Prices change every day: each product's page has today's cheapest store in your market.`,
  },
];
