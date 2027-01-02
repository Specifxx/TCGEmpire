import type { Article } from "../articles";

// Chain stores that sell Riftbound, one guide for the US and one for the UK (owner, 2027-01-02: "we don't have the retailer guides ... mainly for the UK, and
// mainly for the US"). Every line was read on 2 January 2027 on the page linked beside it. Stock is dated, because it moves daily; what another game's cards do at a
// chain (Pokémon's queues) is never said of Riftbound. Store prices are 2 January 2027's (data/price-history/store-sealed), dated in the text, no store named.
export const CHAIN_STORE_ARTICLES: Article[] = [
  {
    slug: "riftbound-at-target-walmart-best-buy-gamestop",
    category: "guide",
    title: "Riftbound at Target, Walmart, Best Buy and GameStop",
    seoTitle: "Riftbound at Target, Walmart, GameStop: Who Has It",
    excerpt:
      "All four big US chains sell Riftbound. What each one stocks, the list price to hold it against, and the rules on limits, returns and drawings.",
    author: "RiftCompare",
    date: "2027-01-02",
    readMins: 8,
    tags: ["where to buy", "sealed", "usa", "retailers", "buying"],
    summary: [
      "**Target, Walmart, Best Buy and GameStop all sell Riftbound.** We found none at Costco.",
      "**Best Buy and GameStop are the two to check first.** A tracker showed 7 of 12 Riftbound products in stock at Best Buy and 4 of 4 at GameStop on 23 December 2026.",
      "**Walmart limits trading cards to five packs or boxes a visit,** and GameStop does not take cards back.",
      "**The list prices:** US$4.99 a pack, US$34.99 a Vault, US$39.99 for Proving Grounds and US$120 a box.",
    ],
    faq: [
      {
        q: "Does Target sell Riftbound cards?",
        a: "Yes. A stock tracker followed eight Riftbound products at Target on 23 December 2026 and three were in stock, among them the Vi Champion Deck at US$11.99.",
      },
      {
        q: "Does Walmart sell Riftbound cards?",
        a: "Yes. Thirteen Riftbound products were tracked at Walmart on 23 December 2026 and four were in stock. Walmart has limited customers to five packs or boxes of trading cards a visit since 5 November 2025.",
      },
      {
        q: "Does Best Buy sell Riftbound booster boxes?",
        a: "Yes. The Radiance booster box was listed at US$119.99 on 23 December 2026, the same as its list price. Products marked High Demand need an account and are sold by reservation.",
      },
      {
        q: "Does GameStop sell Riftbound cards?",
        a: "Yes. All four Riftbound products tracked there were in stock on 23 December 2026, including Radiance packs at US$4.99. Its help page says trading cards can't be returned.",
      },
      {
        q: "Is Riftbound sold at Costco?",
        a: "We found no Riftbound product at Costco when we looked on 2 January 2027.",
      },
    ],
    shop: [
      { label: "Riftbound booster boxes on eBay", query: "Riftbound booster box" },
      { label: "Riftbound Vault Bundles on eBay", query: "Riftbound Vault Bundle" },
      { label: "Riftbound Proving Grounds on eBay", query: "Riftbound Proving Grounds" },
    ],
    browseCta: {
      href: "/sealed",
      label: "Compare today's sealed prices →",
      blurb: "What card stores charge for the same box, Vault or deck today, so you know whether a chain's price is a good one.",
    },
    body: `All four big US chains sell Riftbound: **Best Buy, GameStop, Walmart and Target**. Riot says local game stores are "the very best place" to buy, and that "select mass market stores" carry it too, without naming them ([Riot's buying guide](https://playriftbound.com/en-us/news/announcements/how-to-buy-riftbound/)). These are the ones we found.

| Chain | In stock, 23 Dec | Know before you go |
| --- | --- | --- |
| Best Buy | 7 of 12 | Scarce items by reservation |
| GameStop | 4 of 4 | No returns on cards |
| Walmart | 4 of 13 | Five packs or boxes a visit |
| Target | 3 of 8 | Some products by drawing |

The counts are products followed by [Restock Buddy](https://restockbuddy.app/collections/riftbound), a stock tracker. They move every day, so read them as which chain bothers to carry the game, not as a promise for this afternoon.

## Know the price first

A chain is worth the trip only if it sells near list price. Hold the sticker against these:

| Product | US list price |
| --- | --- |
| Booster pack | US$4.99 |
| Vault Bundle | US$34.99 |
| Proving Grounds | US$39.99 |
| Gift of the Rift | US$109 |
| Booster box, 24 packs | US$120 |

Some sets sell below list at card stores. Radiance is one: paying US$119.99 for its box means paying full price for something [card stores discount](/sealed). For older sets that stores now sell above list, a chain at list price is a find. [Every Riftbound list price](/guides/riftbound-msrp-list-prices) is on its own page.

[[shop]]

## Riftbound at Best Buy

Best Buy had the widest range of the four. On 23 December it listed the Radiance booster box at US$119.99, a Vault at US$34.99 and Gift of the Rift at US$109.99.

Proving Grounds was another story. Its page showed US$62.89, well over the US$39.99 list price, when we opened it on 2 January. It was also marked as a High Demand Product. That means you need a Best Buy account, you buy through a reservation, and it ships to you: no store pickup.

So at Best Buy, read the price before the stock. "Available" does not mean "at list".

## Riftbound at GameStop

Four products were followed at GameStop and all four were in stock, including single Radiance packs at US$4.99. It is a good place to buy a pack or two without paying postage.

One rule to know: GameStop's help page lists trading cards, and products that contain them, among the [things you can't return](https://gamestop-cs.freshdesk.com/support/solutions/articles/156000382589-what-items-can-t-be-returned-), online or in a store. Check that the wrap is whole before you leave the counter.

## Riftbound at Walmart

Walmart listed the most Riftbound products and had the fewest of them in stock: 4 of 13.

Two things to watch:

- **The limit.** Since 5 November 2025 it has been [five packs or boxes of trading cards](https://kotaku.com/pokemon-trading-card-tcg-scalper-walmart-purchase-limit-2000641073) a visit, in stores and online. It was brought in for Pokémon, and the notice speaks of trading cards in general.
- **The seller.** Walmart's site also carries other sellers. Look for "Sold by" on the product page. If it is not Walmart, the price and the returns are that seller's.

## Riftbound at Target

Three of eight products were in stock at Target, among them the Vi Champion Deck at US$11.99. Another Champion Deck was listed at US$19.99 and sold out.

Target sells some high demand products by [drawing](https://www.target.com/help/article/000229295). You sign in and enter once, for free. Entering early makes no difference. If you are picked you have 24 hours to buy, and it ships to you. We have not seen a Riftbound drawing at Target, so for now you can just order.

## What card stores charge for the same things

This is the check most people skip. Below is the lowest in-stock price at an independent US store on 2 January 2027, before shipping, next to the list price a chain would normally charge. Marketplaces are left out.

| Product | List price | Card stores from | Stores with it |
| --- | --- | --- | --- |
| Radiance pack | US$4.99 | US$3.95 | 31 |
| Vendetta pack | US$4.99 | US$4.99 | 34 |
| Unleashed pack | US$4.99 | US$6.00 | 17 |
| Spirit Forged pack | US$4.99 | US$6.00 | 19 |
| Radiance Vault | US$34.99 | US$27.95 | 40 |
| Vendetta Vault | US$34.99 | US$34.95 | 25 |
| Unleashed Vault | US$34.99 | US$50.00 | 6 |
| Proving Grounds | US$39.99 | US$37.99 | 25 |
| Radiance box | US$120 | US$84.95 | 60 |
| Vendetta box | US$120 | US$99.00 | 39 |
| Origins box | US$120 | US$138.50 | 39 |
| Unleashed box | US$120 | US$139.99 | 16 |

It splits the sets in two.

**Radiance and Vendetta boxes are cheaper at a card store.** At list price a Radiance box costs US$35 more at a chain. Postage takes some of that back, so count it. On a single pack it can take all of it, and then the chain wins. A few packs at a time is what a chain is for.

**Origins, Spirit Forged and Unleashed are worth a look on any chain's shelf.** At list price an Unleashed Vault saves you US$15 and an Origins box nearly US$20. That's where walking past the card aisle pays. We can't tell you that a given shop has one, and an old set does not stay on a shelf long at list price.

## What to buy for a beginner

If you came for a present or a first game, skip the packs. A random pack can't be played with on its own.

- **Proving Grounds** is the box made for learning. It holds four decks, so four people can sit down with it, and the list price is US$39.99. Look at the price twice at a chain: Best Buy showed US$62.89 for it, while 25 card stores had it from US$37.99.
- **A Champion Deck** is one ready-made deck. Target's US$11.99 for Vi was a fair price, though 44 card stores had that deck too, from US$9.99.
- **Showdown Decks** are two decks in one box, made to play each other. The list price is US$34.99. At card stores the Radiance pair started at US$12.99 and the Vendetta pair at US$10.00.

A second edition of Proving Grounds is due on 19 February 2027, also at US$39.99. If nobody needs it this month, it may be worth the wait.

## Riot's own drawings are separate

Riot runs drawings too, on its own store, for products that are short. Those are free as well, need a Riot account and give a winner 24 hours to buy. They are the only way to buy some boxes at list price. Our page on [Riot's drawings](/blog/riftbound-kda-couture-collection-worlds-2026-edition) explains how they work, and [Riot's own 2026 list](https://playriftbound.com/en-us/news/announcements/riftbounds-2026-drawings) says what was offered.

## Chain or card store?

- **One or two packs today:** a chain near you. Nothing to post, and US$4.99 is the list price.
- **A full box:** compare card stores first. For a set in good supply they often ask less than list.
- **A set that has sold through:** look everywhere. A chain that restocks at list price will beat a card store that prices by demand.
- **A launch:** pre-order at a card store. Chains tend to put stock up without notice. [Legacy](/legacy-preorders) is out on 29 January 2027, and we list who is taking orders.

If you can wait, watch the product here instead of refreshing five sites. Every sealed page has a price alert, free, by email.

## How to check stock without driving

- **Search by set name, not by game.** "Riftbound Radiance" finds more than "League of Legends cards", because each chain files the game in a different place.
- **Set your own store on the chain's site.** Online stock and shelf stock are separate. A product can be sold out to ship and sitting in a shop near you.
- **Ring before you go** for anything you would be annoyed to miss. Ask for the product by name, because "Riftbound cards" may get you an answer about Pokémon.
- **Look at the trading card aisle and the front of the shop.** Chains move small boxes around, above all after a launch.

## Before you pay

1. The price is at or near the list price above.
2. The page says the chain itself is the seller.
3. You have checked the returns rule.
4. It is the set you wanted. A Vault from one set looks a lot like the next.

Stock and rules were read on 2 January 2027, and the stock counts are from 23 December 2026. We have no connection with any of these chains. For card stores and marketplaces, see [where to buy Riftbound cards](/guides/where-to-buy-riftbound-cards). In the UK, see [Riftbound at HMV and GAME](/guides/riftbound-at-hmv-and-game-uk).
`,
  },
  {
    slug: "riftbound-at-hmv-and-game-uk",
    category: "guide",
    title: "Riftbound at HMV and GAME: UK High Street Guide",
    seoTitle: "Riftbound at HMV & GAME UK: Packs, Prices and Delivery",
    excerpt:
      "HMV and GAME both sell Riftbound packs at £4.99, the UK list price. What each stocks, what delivery adds, and when a card shop is the better buy.",
    author: "RiftCompare",
    date: "2027-01-02",
    readMins: 8,
    tags: ["where to buy", "sealed", "uk", "retailers", "buying"],
    summary: [
      "**HMV and GAME both list Riftbound.** A Radiance pack is £4.99 at each, which is the UK list price.",
      "**HMV has the wider range:** packs from four sets, plus the Gift of the Rift Bundle.",
      "**Delivery can double the price of one pack.** GAME charges £4.99, so a single pack is a shop purchase.",
      "**For a box or a Vault, card shops have more choice** and often ask less than list.",
    ],
    faq: [
      {
        q: "Does HMV sell Riftbound cards?",
        a: "Yes. HMV lists Riftbound packs from Radiance, Vendetta, Unleashed and Spirit Forged, and the Gift of the Rift Bundle. A Radiance pack was £4.99 on 2 January 2027.",
      },
      {
        q: "Does GAME sell Riftbound cards?",
        a: "Yes. GAME listed the Radiance pack at £4.99 when we looked on 2 January 2027, but it was out of stock online.",
      },
      {
        q: "Do Smyths or Argos sell Riftbound?",
        a: "We found no Riftbound product at either when we looked on 2 January 2027. Both sell other trading card games.",
      },
      {
        q: "How much is a Riftbound pack in the UK?",
        a: "The UK list price is £4.99 a pack, £34.99 for a Vault Bundle and £39.99 for Proving Grounds.",
      },
    ],
    shop: [
      { label: "Riftbound booster boxes on eBay", query: "Riftbound booster box" },
      { label: "Riftbound Vault Bundles on eBay", query: "Riftbound Vault Bundle" },
      { label: "Riftbound booster packs on eBay", query: "Riftbound booster pack" },
    ],
    browseCta: {
      href: "/sealed",
      label: "Compare today's UK prices →",
      blurb: "Choose the UK at the top of the page to see every box, Vault and pack at British card shops, in pounds.",
    },
    body: `Two UK high street chains list Riftbound: **HMV** and **GAME**. Both price a Radiance pack at **£4.99**, which is the list price, so there is nothing to choose between them on cost. The difference is range and delivery.

| Shop | What we found | Delivery |
| --- | --- | --- |
| HMV | Packs from four sets, Gift of the Rift | £2.99, free from £25 |
| GAME | Radiance packs, out of stock online | £4.99 |
| Smyths | No Riftbound found | – |
| Argos | No Riftbound found | – |

We read these pages on 2 January 2027.

## The UK list prices

| Product | UK list price |
| --- | --- |
| Booster pack | £4.99 |
| Vault Bundle | £34.99 |
| Proving Grounds | £39.99 |
| Gift of the Rift | £99.99 |

They come from Asmodee UK, the distributor. There is no published price for a full box, but 24 packs at £4.99 come to £119.76. The same page for the US, with what stores charge beside it, is [every Riftbound list price](/guides/riftbound-msrp-list-prices).

[[shop]]

## Riftbound at HMV

HMV keeps Riftbound with its other trading cards. Its site lists single packs from Radiance, Vendetta, Unleashed and Spirit Forged, and the Gift of the Rift Bundle. The [Radiance pack](https://hmv.com/store/pop-culture/trading-cards/radiance-sleeved-booster-pack-riftbound-league-of) was £4.99.

Ordering online costs £2.99 under £25 and nothing above it, with some exclusions. If you only want a pack or two, ring your nearest shop: HMV will tell you whether it has one and can put it aside.

The older sets are the reason to look. Most shops put the newest set out front, and HMV still lists packs from Spirit Forged and Unleashed beside it. Check the price on those, because we could only read the Radiance one.

## Riftbound at GAME

GAME lists the [Radiance pack](https://www.game.co.uk/league-of-legends-riftbound-league-of-legends-tcg---set-05---radiance---booster-pack-741175) at £4.99. It was out of stock online when we looked.

Delivery is £4.99, to your home or to a store. On one pack that doubles the price, so GAME makes sense if you find packs in a shop or are buying something else. Its returns are refunds only, within 28 days.

## What UK card shops charge for the same things

These are the lowest in-stock prices at independent British card shops on 2 January 2027, in pounds and before delivery. Marketplaces are left out.

| Product | List price | Card shops from | Shops with it |
| --- | --- | --- | --- |
| Radiance pack | £4.99 | £3.99 | 10 |
| Vendetta pack | £4.99 | £3.99 | 11 |
| Unleashed pack | £4.99 | £4.50 | 4 |
| Spirit Forged pack | £4.99 | £4.49 | 4 |
| Radiance Vault | £34.99 | £24.95 | 8 |
| Vendetta Vault | £34.99 | £20.00 | 7 |
| Proving Grounds | £39.99 | £24.99 | 7 |
| Gift of the Rift | £99.99 | £119.99 | 2 |
| Radiance box | £119.76 | £74.99 | 10 |
| Vendetta box | £119.76 | £74.99 | 10 |
| Spirit Forged box | £119.76 | £89.99 | 7 |
| Unleashed box | £119.76 | £104.95 | 8 |

The list price of a box is 24 packs at £4.99, as above.

Almost everything is under list. That is different from the US, where Spirit Forged and Unleashed sell above it. So a British shop that asks the full list price is not giving you a bargain on anything in the table, with one exception.

**The exception is Gift of the Rift.** Only two card shops had it, and the lower price was £119.99, £20 over list. HMV lists this one. We could not read its price from here, so look at it: near £99.99, it is the best thing on HMV's Riftbound shelf.

Loose packs are close. A pack is 50p to £1 cheaper at a card shop, and postage on one pack costs more than that. If you pass an HMV anyway, buy the pack there. If you want ten, put them in one card shop order, or buy a Vault or a box.

## Packs, a Vault or a box?

Work it out per pack, using today's figures:

- **Single packs at HMV or GAME:** £4.99 each.
- **A Radiance Vault at a card shop:** £24.95 for six packs, or £4.16 a pack. You also get runes, foil promo tokens and a storage box.
- **A Vendetta Vault:** £20.00 for six, or £3.33 a pack.
- **A Radiance or Vendetta box:** £74.99 for 24 packs, or £3.12 a pack.

So the same money that buys six packs at the till buys nearly ten in a box. That only helps if you want that many packs of one set. If you want a certain card, buy the single instead: opening packs for one card is the dearest way to get it.

## What to buy as a present

A pack makes a nice extra, but nobody can play with it alone. These work out of the box:

- **Proving Grounds** has four decks and teaches the game. The list price is £39.99, and seven card shops had it from £24.99. A second edition is due on 19 February 2027.
- **Showdown Decks** are two decks made to play each other. The Radiance pair started at £18.00 and the Vendetta pair at £19.99.
- **A Champion Deck** is a single ready deck. The Vi deck from Unleashed started at £14.95, and Rumble from Spirit Forged at £16.85.

We did not find any of these three at HMV or GAME. They may still turn up in a branch, because a shop's shelf does not always match the website.

## When a card shop is better

For a pack on the way home, the high street is fine. For anything bigger, look at card shops first:

- **A booster box.** We found none at either chain. Card shops had four different sets under £105 on 2 January.
- **A Vault Bundle.** We found none at either chain, and card shops sell Radiance and Vendetta Vaults well under list.
- **A pre-order.** Card shops open orders weeks ahead. [Legacy](/legacy-preorders) is out on 29 January 2027.
- **Playing.** The chains sell cards. A local game shop also runs the events.

On [the sealed comparison](/sealed), choose the UK at the top and every price is from a British shop, in pounds.

## Amazon UK

Riftbound turns up on Amazon UK too. Several sellers can share one product page there, so look at who the item is sold by and hold the price against the list above. If a box arrives looking wrong, photograph it before you open it.

## Legacy: the next set

Legacy comes out on 29 January 2027, and it is the next chance to see new Riftbound packs on the high street. We found no Legacy listing at HMV or GAME on 2 January.

UK card shops are already taking orders. The lowest prices we found were:

| Legacy product | UK shops from | Shops taking orders |
| --- | --- | --- |
| Booster box | £104.95 | 4 |
| Vault Bundle | £33.95 | 3 |
| Champion Deck, each of four | £19.95 | 3 |

That box is £15 under 24 packs at list price, so there is no need to wait for a chain to open orders. Radiance started at the same kind of price: its cheapest box was £105 in the UK on release day, and £74.99 by 2 January. If you only want packs to open and don't mind when, patience has paid so far. If you want to play at launch, order now.

## How to check before you travel

- **Ring the branch.** Ask for "Riftbound, the League of Legends card game", and name the set. Staff know Pokémon, and a vague question gets a vague answer.
- **Ask how many they will sell you.** Shops can limit packs at a launch, and it is better to hear that on the phone.
- **Check the website for the price, not the stock.** A pack can be out of stock online and on the shelf in town.
- **Go early on release day** if you want a new set from the high street. We have not seen HMV or GAME promise stock for Legacy on 29 January 2027, so treat a pre-order at a card shop as the safe plan.

## Before you pay

1. Add delivery to the price of a small order.
2. Check the set name. Packs from different sets sit side by side.
3. Check who the seller is on a marketplace.
4. Compare it with [today's card shop prices](/sealed).

We have no connection with HMV or GAME. In the US, see [Riftbound at Target, Walmart, Best Buy and GameStop](/guides/riftbound-at-target-walmart-best-buy-gamestop). For every kind of shop, see [where to buy Riftbound cards](/guides/where-to-buy-riftbound-cards).
`,
  },
];
