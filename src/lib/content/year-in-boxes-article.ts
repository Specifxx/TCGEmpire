import type { Article } from "../articles";
import { storyBars, storyShelf, storyTimeline } from "../story";

// What each booster box did in the last weeks of 2026, for a reader deciding on a Legacy pre-order. Every price is an independent
// store's cheapest in-stock price from data/price-history/store-sealed (never a marketplace): 23 October 2026, the day Radiance came
// out, against 29 December. That record starts on 9 October, so the article says nothing about earlier prices.
export const YEAR_IN_BOXES_ARTICLES: Article[] = [
  {
    slug: "riftbound-box-prices-2026-did-waiting-pay",
    category: "blog",
    title: "Riftbound Box Prices in 2026: Did Waiting Pay?",
    seoTitle: "Riftbound Booster Box Prices 2026: Every Set, Then and Now",
    excerpt:
      "All five Riftbound booster boxes cost less now than on Radiance's release day. What each one did, and what it means for a Legacy pre-order.",
    author: "RiftCompare",
    date: "2026-12-29",
    readMins: 8,
    tags: ["sealed", "booster box", "prices", "2026", "legacy", "buying"],
    summary: [
      "**Yes, waiting paid on every set.** On 29 December 2026 the cheapest US store price of all five Riftbound booster boxes was lower than on 23 October.",
      "**Radiance went from US$133.99 on its release day to US$84.95**, well under the US$120 list price of a box.",
      "**Origins fell the most**, from US$239.99 to US$139.50. Spirit Forged is now the dearest box in the US at US$149.95.",
      "**Legacy** (29 January 2027) starts at US$119.99 to pre-order. In late October the only store listing it asked US$159.99.",
    ],
    faq: [
      {
        q: "What is the cheapest Riftbound booster box right now?",
        a: "Radiance. On 29 December 2026 the cheapest in-stock box at a US store was US$84.95. It was also the cheapest of the five in the UK (£75), the EU (€94.50), Canada (C$127.95) and Australia (A$169.95).",
      },
      {
        q: "Do Riftbound boxes get cheaper after release?",
        a: "Radiance did: US$133.99 on release day, US$109.99 a week later and US$84.95 nine weeks later at the cheapest US store. That is one release, so treat it as a guide and not a rule.",
      },
      {
        q: "Which Riftbound box is the most expensive?",
        a: "Spirit Forged in the US, at US$149.95 on 29 December 2026. In the UK, the EU and Australia it is Origins, the first set.",
      },
      {
        q: "What is the next Riftbound booster box?",
        a: "Legacy, out on 29 January 2027, then The Reckoning on 30 April 2027. Riot has two more sets planned for the second half of 2027 and has not dated them.",
      },
    ],
    browseCta: {
      href: "/sealed",
      label: "Compare Riftbound box prices →",
      blurb: "Every booster box, bundle and deck, cheapest store first, in your own market.",
    },
    story: [
      storyShelf([
        { src: 635368, alt: "Riftbound Origins booster box", href: "/sets/origins" },
        { src: 661934, alt: "Riftbound Spirit Forged booster box", href: "/sets/spiritforged" },
        { src: 678150, alt: "Riftbound Unleashed booster box", href: "/sets/unleashed" },
        { src: 693380, alt: "Riftbound Vendetta booster box", href: "/sets/vendetta" },
        { src: 711365, alt: "Riftbound Radiance booster box", href: "/sets/radiance" },
      ]),
      storyBars("Cheapest in-stock booster box at a US store. Solid bar: 29 December 2026. Pale bar: 23 October 2026.", [
        { label: "Spirit Forged", value: 149.95, show: "US$149.95", before: 199.99, beforeShow: "US$199.99 on 23 October", note: "down 25%" },
        { label: "Unleashed", value: 139.99, show: "US$139.99", before: 169.99, beforeShow: "US$169.99 on 23 October", note: "down 18%" },
        { label: "Origins", value: 139.5, show: "US$139.50", before: 239.99, beforeShow: "US$239.99 on 23 October", note: "down 42%" },
        { label: "Vendetta", value: 98, show: "US$98.00", before: 130.99, beforeShow: "US$130.99 on 23 October", note: "down 25%" },
        { label: "Radiance", value: 84.95, show: "US$84.95", before: 133.99, beforeShow: "US$133.99 on 23 October", note: "down 37%" },
      ]),
      storyTimeline([
        { when: "13 February 2026", title: "Spirit Forged opens the year", text: "The second set. It is the dearest box in the US today, at US$149.95, and only 15 US stores we track still have one.", photo: { src: 661934, alt: "Riftbound Spirit Forged booster box", href: "/sets/spiritforged" } },
        { when: "8 May 2026", title: "Unleashed", text: "219 numbered cards. The cheapest US box has sat at US$139.99 since the start of December.", photo: { src: 678150, alt: "Riftbound Unleashed booster box", href: "/sets/unleashed" } },
        { when: "31 July 2026", title: "Vendetta", text: "US$130.99 in late October, US$99.99 by the end of November, US$98 now. 41 US stores have it in stock.", photo: { src: 693380, alt: "Riftbound Vendetta booster box", href: "/sets/vendetta" } },
        { when: "23 October 2026", title: "Radiance", text: "US$133.99 on the day and US$109.99 a week later. It has stayed under US$90 since the first week of December.", photo: { src: 711365, alt: "Riftbound Radiance booster box", href: "/sets/radiance" } },
        { when: "29 January 2027", title: "Legacy", text: "The biggest set since Origins, with 239 numbered cards. US store pre-orders start at US$119.99.", photo: { src: "/legacy-spoilers/lgc-223-lux-light-of-demacia.jpg", alt: "Lux, Light of Demacia, a card from Riftbound Legacy", href: "/sets/legacy" }, soon: true },
        { when: "30 April 2027", title: "The Reckoning", text: "264 numbered cards. A few shops already list it, and there is no hurry.", soon: true },
      ]),
    ],
    body: `Riftbound put out four sets in 2026. It was a very good year for the game, and a poor one for anybody who paid the first price they saw. We record the cheapest in-stock box at every store we track each day, so we can show what each one did from the day Radiance came out to the last week of the year.

[[story:0]]

## Every Riftbound box, October against now

[[story:1]]

Nothing went up. Origins dropped by about US$100 a box. It is also the box with the best explanation: more of them reached shops. In late October five US stores we read had one, and now 37 do. Riot says no further printing is planned at the moment, and our guide to [whether Origins is still being printed](/guides/is-riftbound-origins-still-being-printed) has its exact words.

Unleashed moved least. It lost US$30 and then stopped, and it has barely changed in a month.

One caution about the size of these falls. We read more shops in December than we did in October, so part of each drop is us finding a cheaper store and not every store cutting its price. The direction is safe, because it is the same on all five boxes. The exact percentages are less so.

## The year in release order

[[story:2]]

Origins came before all of these, on 31 October 2025, so its launch belongs to the year before.

Look at the Radiance entry. The price on release day was not the low. It was not close to the low. Somebody who bought a week later paid US$24 less, and somebody who waited nine weeks paid US$49 less, for the same sealed box.

## Radiance, week by week

This is the clearest record we have of a Riftbound box from release day on, so it is the best guide to what a new set does.

| Day | Cheapest US store | US stores with stock |
| --- | --- | --- |
| 23 October (release) | US$133.99 | 7 |
| 30 October | US$109.99 | 17 |
| 6 November | US$101.99 | 16 |
| 14 November | US$97.99 | 15 |
| 20 November | US$93.99 | 17 |
| 3 December | US$90.99 | 58 |
| 16 December | US$86.68 | 58 |
| 29 December | US$84.95 | 58 |

About four fifths of the whole fall came in the first four weeks. After that it was a few dollars at a time. So the reward for waiting is large at first and then small, and there is little reason to hold off past the first month. We left out Black Friday weekend, when one store listed a box at US$57.88 for a few days and nobody else came near it.

## Why Radiance fell so quickly

Shops did it by competing. Seven US stores in our record had a Radiance box in stock on release day. By the end of December there were 58. When that many shops hold the same box, one of them always wants to move it, and the others follow.

The [list price](/guides/riftbound-msrp-list-prices) matters too. Riot's list price for a box is US$120. On release day the cheapest store was charging more than that, which only works while boxes are scarce. Once every shop had stock, the price went through the list price the next day and kept going.

Vendetta did the same thing more slowly. Forty-one US stores have it, and it is US$98.

The two boxes that have held up are the two that fewer shops have. Fifteen US stores have Spirit Forged and 17 have Unleashed. If one of those dries up, its price has room to climb. If either is printed again, it will go the way Origins did. Nobody outside Riot knows which, so we would not buy a second box on a guess.

## What a box costs in each market today

These are the cheapest in-stock store prices on 29 December 2026, each in the store's own currency. Nothing here is converted.

| Box | US | UK | EU | Canada | Australia |
| --- | --- | --- | --- | --- | --- |
| [Origins](/sets/origins) | US$139.50 | £150.00 | €169.90 | C$194.99 | A$349.00 |
| [Spirit Forged](/sets/spiritforged) | US$149.95 | £99.99 | €129.50 | C$200.74 | A$269.00 |
| [Unleashed](/sets/unleashed) | US$139.99 | £99.99 | €130.50 | C$209.99 | A$229.99 |
| [Vendetta](/sets/vendetta) | US$98.00 | £79.99 | €109.50 | C$129.99 | A$174.95 |
| [Radiance](/sets/radiance) | US$84.95 | £75.00 | €94.50 | C$127.95 | A$169.95 |
| [Legacy](/sets/legacy), pre-order | US$119.99 | £104.95 | €119.00 | C$159.99 | A$199.99 |

Two things stand out. Radiance is the cheapest of the five boxes everywhere, so the answer to "which box should I open" does not depend on where you live. Origins does depend on it. Only two UK stores and two Australian stores we track have one, and both markets charge far more for it than for any other set.

Prices move daily, so check [the live sealed list](/sealed) before you pay, and add the postage. A box that is US$5 cheaper and costs US$12 to send is not cheaper.

## Should you pre-order Legacy or wait?

**If you want to open Legacy on 29 January, pre-order.** The cheapest US store pre-order is US$119.99, which is the usual US$120 list price of a box. In late October the only store listing it wanted US$159.99. You are no longer paying extra to be early. Private sellers on TCGplayer ask a little less, from US$108.99 today.

**If you only want the box at a good price, this year says wait two or three weeks.** Radiance was US$133.99 on the day and US$101.99 two weeks later. Vendetta and Radiance both end the year under US$100.

We can't promise Legacy will follow them. It is a bigger set, with 239 numbered cards against 167 for Radiance. Riot has said it is the first set designed with drafting in mind, and drafts use up sealed boxes. Either of those could keep the price up for longer. Eleven US stores have it open for pre-order now, which is more than Radiance had in stock on its release day, and that points the other way.

A middle road is to put [a price alert](/alerts) on the box at a number you would be happy to pay, and let it tell you. Our [Legacy pre-order page](/legacy-preorders) lists every store that has opened orders so far.

## The cheaper ways in

A box is not the only way to start 2027. These were the cheapest US store prices on 29 December.

- **Vendetta Showdown Decks, US$10.** Two ready-made decks, so two people can play the same evening. 77 US stores have it.
- **Radiance Showdown Decks, US$12.99.** The same idea with the newest cards, at 54 US stores.
- **Unleashed Champion Deck (Vi), US$9.99.** One deck for one player, at 44 US stores.
- **Radiance Vault Bundle, US$27.95.** Six packs, runes and a storage box, for somebody who wants to open a few packs and not 24.
- **Proving Grounds, US$39.99.** The learn-to-play box for up to four people. A second edition with new champions is due on 19 February 2027, so there is a case for holding off on this one.

## What 2027 looks like for box buyers

Riot has given dates for two sets, Legacy on 29 January and The Reckoning on 30 April. Two more are planned for the second half of the year. That is four chances to pay a launch price, and four chances to skip it. Every date, set size and theme we know is in the [2027 set roadmap](/blog/riftbound-2027-set-roadmap).

It should be a bigger year than this one. Legacy and The Reckoning are each larger than any set Riot put out in 2026, and the game goes into January with far more shops stocking it than it had in the autumn. For anybody buying boxes, more shops is the best news there is.

## How we counted

Each price is the lowest one at an independent store that had the box in stock that day, in that store's market. We leave out marketplaces, where one private seller can set the number. We leave out Japanese and Chinese boxes, which are different products. We do not add postage, because it depends on your address. Our record in this form starts on 9 October 2026, which is why this post starts at the Radiance release and not in January.

## What we'd do

- **Want something to open now:** Radiance at US$84.95. It is the cheapest box in every market we checked and the newest. It works out at about US$3.54 for each of its 24 packs.
- **Want one box from the early sets:** Unleashed is US$10 cheaper than Spirit Forged, and it has been the steadiest of the five.
- **Buying for a deck:** skip the box. Our [box value tool](/tools/box-ev) shows what an average box returns in single cards.
- **Legacy:** pre-order only if you want it on day one. Otherwise set an alert and look again in the middle of February.

*Prices are the cheapest in-stock price at an independent store in each market, read by RiftCompare on 29 December 2026. Marketplace listings are left out. Release dates and card counts are Riot's.*`,
  },
];
