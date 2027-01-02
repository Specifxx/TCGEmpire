import type { Article } from "../articles";
import { storyBars, storyShelf } from "../story";

// What Riftbound single cards did in December 2026, from data/price-history/tcg-market (TCGplayer's US market price per card per day).
// Cards of Origins, Spirit Forged, Unleashed, Vendetta and Radiance worth US$5 or more on 1 December: 376 with a price on 1 December and on
// 2 January 2027. Bands are by the 1 December price; "down" and "up" mean by more than 1%; the change is the middle card's. Box prices are the
// cheapest independent US store (data/price-history/store-sealed). These are dated facts and never change. No cause is claimed for any card.
export const DECEMBER_CARDS_ARTICLES: Article[] = [
  {
    slug: "riftbound-card-prices-december-2026",
    category: "blog",
    title: "Riftbound Card Prices in December: Cheap Cards Fell, Dear Ones Held",
    seoTitle: "Riftbound Card Prices: What December 2026 Did",
    excerpt:
      "Riftbound cards worth US$5 to US$20 lost about a quarter of their price in December. Cards over US$100 did not move. What changed, card by card.",
    author: "RiftCompare",
    date: "2027-01-02",
    readMins: 7,
    tags: ["singles", "prices", "market", "radiance", "origins", "buying"],
    summary: [
      "**Riftbound singles got cheaper in December.** The middle card worth US$5 or more lost 7% between 1 December 2026 and 2 January 2027.",
      "**Cheap cards did the falling.** Cards between US$5 and US$20 lost 24%. Cards over US$100 finished where they started.",
      "**Radiance fell most**, 15% for the middle card, and 47 of its 50 cards over US$5 went down.",
      "**The Seals halved.** Origins' Seal of Rage went from US$15.12 to US$7.02, and Seal of Focus from US$18.90 to US$7.92.",
    ],
    faq: [
      {
        q: "Are Riftbound cards going down in price?",
        a: "In December 2026 most did. Of 376 cards worth US$5 or more on 1 December, 252 were cheaper on 2 January 2027, 72 were dearer and the rest had barely moved, by TCGplayer's market price.",
      },
      {
        q: "Which Riftbound cards went up in December 2026?",
        a: "Irelia, Fervent from Spirit Forged went from US$16.72 to US$27.75, Baron Nashor from US$30.71 to US$46.19, and the overnumbered Fiora, Grand Duelist from US$84.03 to US$130.05.",
      },
      {
        q: "Is now a good time to buy Riftbound singles?",
        a: "For cards you will play with, prices are kinder than they were a month ago. Nobody can say whether they have stopped falling, so buy what you need and set an alert on the rest.",
      },
      {
        q: "Did Riftbound booster boxes fall in December too?",
        a: "Only a little. The cheapest US store price of an Unleashed box stayed at US$139.99, Origins went from US$139.99 to US$138.50 and Radiance from US$90.99 to US$84.95.",
      },
    ],
    browseCta: {
      href: "/movers",
      label: "See this week's price moves →",
      blurb: "The cards that rose and fell most, updated from the latest prices.",
    },
    story: [
      storyBars("How far the middle card moved, 1 December 2026 to 2 January 2027, by what it cost on 1 December. The longer the bar, the more of its price it kept.", [
        { label: "US$5 to US$20", value: 76, show: "76%", note: "110 cards, down 24%" },
        { label: "US$20 to US$100", value: 91, show: "91%", note: "129 cards, down 9%" },
        { label: "Over US$100", value: 100, show: "100%", note: "137 cards, no change" },
      ]),
      storyShelf([
        { src: "/card-art/ogn-303-298-83981e813ecd5837.webp", alt: "Ahri, Nine-Tailed Fox, overnumbered card from Riftbound Origins", href: "/card/ahri-nine-tailed-fox-ogn-303-298" },
        { src: "/card-art/sfd-251-221-3393a626a5dee91f.webp", alt: "Fiora, Grand Duelist, overnumbered card from Riftbound Spirit Forged", href: "/card/fiora-grand-duelist-sfd-251-221" },
        { src: "/card-art/ogn-122-298-60ac3011864009ec.webp", alt: "Time Warp, an Epic card from Riftbound Origins", href: "/card/time-warp-ogn-122-298" },
        { src: "/card-art/unl-147a-219-ca31efc7e78a9aa0.webp", alt: "Baron Nashor alternate art card from Riftbound Unleashed", href: "/card/baron-nashor-unl-147a-219" },
      ]),
    ],
    body: `Most Riftbound cards were cheaper on 2 January than they were on 1 December. That is the headline, and it hides the useful part. The fall was almost all in cards that cost less than US$20. The expensive end of the game did nothing at all.

We keep TCGplayer's market price for every Riftbound card, every day. For this post we took the five main sets, kept every card worth US$5 or more on 1 December, and compared each one with its price on 2 January. That left 376 cards.

## The cheaper the card, the further it fell

[[story:0]]

| Price on 1 December | Cards | Went down | Went up | The middle card |
| --- | --- | --- | --- | --- |
| US$5 to US$20 | 110 | 86 | 23 | down 24% |
| US$20 to US$100 | 129 | 108 | 15 | down 9% |
| Over US$100 | 137 | 58 | 34 | no change |

We had half expected the reverse. A US$300 card looks like the one with room to drop. It was the US$12 card that did it.

Part of the answer is what these cards are for. Many cards under US$20 are ones people buy to put in decks. Anyone opening a box pulls some, and the spare copies get listed. Cards over US$100 are mostly signatures, overnumbered art and metal prize cards, which few people have and fewer sell in any given month. Forty-five of those 137 did not move by even 1%.

That last number is a warning as much as a comfort. A price that never changes can mean nobody bought one. Before you pay four figures for a card because its price "held", check when it last sold, and not only what it is listed for.

## It started in the first week

This was not a Christmas effect. The cheap cards were already 8% down by 8 December.

| Day | US$5 to US$20 | US$20 to US$100 | Over US$100 |
| --- | --- | --- | --- |
| 8 December | down 8% | down 1% | no change |
| 15 December | down 13% | down 3% | no change |
| 22 December | down 15% | down 6% | no change |
| 25 December | down 17% | down 7% | no change |
| 29 December | down 20% | down 7% | no change |
| 2 January | down 24% | down 9% | no change |

Each figure is the middle card's price against 1 December. It has not levelled off. The cheap cards lost another 4 points between 29 December and 2 January, so we would not call this finished.

## Radiance fell most, and Spirit Forged least

| Set | Cards over US$5 | Went down | Went up | The middle card |
| --- | --- | --- | --- | --- |
| [Radiance](/sets/radiance) | 50 | 47 | 2 | down 15% |
| [Vendetta](/sets/vendetta) | 66 | 54 | 11 | down 11% |
| [Origins](/sets/origins) | 93 | 58 | 20 | down 5% |
| [Unleashed](/sets/unleashed) | 86 | 49 | 18 | down 4% |
| [Spirit Forged](/sets/spiritforged) | 81 | 44 | 21 | down 2% |

The order is the order you would guess, newest first. Radiance came out on 23 October, so December was its second month on sale, and people were still opening it. It is also the cheapest box in the shops, at US$84.95, which helps keep fresh copies coming.

Some Radiance cards at the top of the set, and what they did:

| Card | 1 December | 2 January |
| --- | --- | --- |
| [Evelynn, Agony's Embrace 175/167](/card/evelynn-agony-s-embrace-rad-175-167) | US$126.40 | US$95.31 |
| [Riven, The Exile 173/167](/card/riven-the-exile-rad-173-167) | US$119.45 | US$81.76 |
| [Sett, Kingpin 183/167](/card/sett-kingpin-rad-183-167) | US$101.37 | US$75.05 |
| [Mordekaiser, Iron Revenant 170/167](/card/mordekaiser-iron-revenant-rad-170-167) | US$107.53 | US$95.91 |
| [Seraphine, Starry-Eyed Songstress 174/167](/card/seraphine-starry-eyed-songstress-rad-174-167) | US$86.99 | US$76.37 |

One Radiance card went firmly the other way. Mordekaiser, Dominating climbed from US$11.35 to US$16.98, and its alternate art from US$16.77 to US$23.16.

## The Origins Seals halved

The clearest fall in the whole game was the Seal cycle from Origins. There are six of them, and all six dropped.

| Card | 1 December | 15 December | 2 January |
| --- | --- | --- | --- |
| [Seal of Focus](/card/seal-of-focus-ogn-081-298) | US$18.90 | US$13.20 | US$7.92 |
| [Seal of Discord](/card/seal-of-discord-ogn-204-298) | US$15.26 | US$13.43 | US$9.21 |
| [Seal of Rage](/card/seal-of-rage-ogn-040-298) | US$15.12 | US$9.43 | US$7.02 |
| [Seal of Unity](/card/seal-of-unity-ogn-245-298) | US$12.32 | US$9.19 | US$5.80 |
| [Seal of Insight](/card/seal-of-insight-ogn-120-298) | US$5.67 | US$4.98 | US$4.38 |
| [Seal of Strength](/card/seal-of-strength-ogn-163-298) | US$5.49 | US$4.16 | US$2.78 |

Bought together, one of each cost US$72.76 on 1 December and US$37.11 on 2 January. If you held off building a deck because of them, look again.

[Time Warp](/card/time-warp-ogn-122-298) is the other big one. It went from US$70.56 to US$43.66, and most of that was gone in the first week. [Kadregrin the Infernal](/card/kadregrin-the-infernal-ogn-038-298) went from US$14.02 to US$5.24.

We can see what happened to these prices. We can't see why, and we would rather say so than guess. What we do know is that far more Origins product reached shops this autumn: five US stores we read had an Origins box in late October, and 37 did at the end of December. More boxes opened means more copies of every card in them.

## The cards that went up

About one card in five rose. These are the ones worth knowing about.

[[story:1]]

| Card | 1 December | 2 January | Change |
| --- | --- | --- | --- |
| [Irelia, Fervent 057/221](/card/irelia-fervent-sfd-057-221) | US$16.72 | US$27.75 | up 66% |
| [Baron Nashor 147a/219](/card/baron-nashor-unl-147a-219) | US$35.33 | US$55.27 | up 56% |
| [Fiora, Grand Duelist 251/221](/card/fiora-grand-duelist-sfd-251-221) | US$84.03 | US$130.05 | up 55% |
| [Baron Nashor 147/219](/card/baron-nashor-unl-147-219) | US$30.71 | US$46.19 | up 50% |
| [Irelia, Fervent 174/166](/card/irelia-fervent-ven-174) | US$81.35 | US$113.16 | up 39% |

Irelia did it in both of her printings, and Baron Nashor in both of his. When every version of a card moves together, people want the card itself. When only one version moves, it is usually that picture they want, or one odd sale.

They did not move in the same way, though. The Spirit Forged Irelia jumped in the first week, to US$31.06, and has drifted down a little since. Baron Nashor peaked at US$55.53 in the middle of the month. Fiora went up a few dollars at a time all month and had not stopped by 2 January.

[Ahri, Nine-Tailed Fox 303/298](/card/ahri-nine-tailed-fox-ogn-303-298) went from US$210.68 to US$200.13. That is as close to nothing as a US$200 card gets.

## Boxes barely noticed

You might expect sealed boxes to fall along with the cards inside them. In December they mostly didn't. These are the cheapest in-stock prices at an independent US store.

| Box | 2 December | 2 January |
| --- | --- | --- |
| Spirit Forged | US$164.95 | US$149.95 |
| Unleashed | US$139.99 | US$139.99 |
| Origins | US$139.99 | US$138.50 |
| Radiance | US$90.99 | US$84.95 |
| Legacy, pre-order | US$129.99 | US$119.99 |

So a box costs roughly what it did, and the ordinary cards in it are worth about a quarter less. That makes opening one for its value a worse bet than it was a month ago. Our [box value tool](/tools/box-ev) works the sum out with today's prices. Boxes did their falling earlier, in October and November, and we covered that in [did waiting pay?](/blog/riftbound-box-prices-2026-did-waiting-pay)

## What we'd do with this

- **Building a deck:** buy the cheap cards now if you want to play this month. A US$12 card in early December is nearer US$9 today. If you can wait, [an alert](/alerts) costs nothing and the line has not flattened yet.
- **Collecting the expensive cards:** there was no sale in December, and no rush either. Take your time over condition.
- **Selling spare playables:** you would have done better a month ago. Holding cards you don't use has cost money every week since.
- **Opening boxes:** do it for fun. December made the numbers worse.
- **Waiting for Legacy:** it comes out on 29 January with 239 numbered cards. A new set moves what people play, and we won't pretend to know which of these cards it helps.

## How we counted

Prices are TCGplayer's market price in US dollars, which comes from recent sales of Near Mint copies. They are not the lowest listing. We used the five main sets and left out promos, the T1 and K/DA collections and Proving Grounds, because a handful of those sell so rarely that one sale can halve the price. A card counts as up or down when it moved by more than 1%. "The middle card" is the median: half the cards did better and half did worse.

If you want to follow a card yourself, every card page has its price history. Our guide to [why Riftbound prices change](/guides/why-riftbound-card-prices-change) explains the usual reasons, and the [weekly movers](/movers) show what is happening now.

*Card prices are TCGplayer's US market price on 1 December 2026 and 2 January 2027, recorded daily by RiftCompare. Box prices are the cheapest in-stock price at an independent US store, leaving out marketplaces and postage.*`,
  },
];
