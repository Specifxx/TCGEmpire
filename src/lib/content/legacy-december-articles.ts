// Legacy, second wave (2026-12-22, owner: "for riftcompare focus on legacy … any legacy spoilers or new mechanics or
// preorders"). Two posts, each for ONE question no page owned (docs/seo-keyword-map.md rows added the same day):
//
//   riftbound-legacy-mechanics-explained      "riftbound legacy new mechanics", "riftbound united"
//   riftbound-legacy-booster-box-vs-vault-bundle  "legacy booster box or vault bundle", "which legacy product to pre-order"
//
// The card table stays owned by /blog/riftbound-legacy-spoilers-set-6 and the pre-order prices by /legacy-preorders.
// Card text is quoted from the cards Riot showed at Convergence Fest (data/public/cards.json, LGC rows). Riot has published
// no rules entry for United, so our reading is labelled as ours. Every price is the cheapest OPEN store pre-order in
// data/public/sealed-listings.json of 22 Dec 2026 02:26 UTC, counted by a script, marketplaces left out.
import type { Article } from "../articles";

const DAY = "2026-12-22";

export const LEGACY_DECEMBER_ARTICLES: Article[] = [
  {
    slug: "riftbound-legacy-mechanics-explained",
    category: "blog",
    title: "Riftbound Legacy Mechanics: United, Repeat, +1 Counters and Gear That Fights",
    seoTitle: "Riftbound Legacy New Mechanics: United, Repeat, Counters",
    excerpt:
      "What the first Legacy cards say about how the set plays: United, Repeat on a Legend, +1 counters, gear that becomes units, and what Riot hasn't explained.",
    author: "RiftCompare",
    date: DAY,
    readMins: 9,
    tags: ["legacy", "mechanics", "rules", "spoilers", "gameplay"],
    hero: {
      src: "/legacy-spoilers/lgc-223-lux-light-of-demacia.jpg",
      alt: "Lux, Light of Demacia, the Riftbound Legacy Legend that prints the word United",
    },
    summary: [
      "**United is the one new keyword shown so far.** It is printed on Lux's Legend. The card's own reminder ties it to a showdown that began with two or more friendly units.",
      "**Repeat is back, on a Legend.** While you or an ally is United, every spell and ability you play during that showdown can be paid for again: 2 Energy and 1 Power for a second run of its effect.",
      "**+1 Might counters are on four of the ten cards shown.** Tryndamere, Singed, Piltovan Demolisher and Conflicted Conscript all place them.",
      "**Gear and tokens are meant to die.** Singed, Piltovan Demolisher and Heimerdinger's Upgrade!!! all reward a board that breaks its own pieces.",
      "**Still unanswered:** Riot has not published the rules for United, or how \"your collection\" works at a tournament. Its overview article is due on 4 January 2027.",
    ],
    faq: [
      {
        q: "What does United mean in Riftbound?",
        a: "United is a new word on Lux, Light of Demacia, a Legend from Riftbound: Legacy. The card's reminder text says you may pay for Repeat \"if the showdown began with 2+ friendly units\", so our reading is that you are United in a showdown that you started with at least two friendly units there. Riot had not published a rules entry for it by 22 December 2026.",
      },
      {
        q: "What are the new mechanics in Riftbound Legacy?",
        a: "The ten Legacy cards shown so far have one new keyword, United. They also use +1 Might counters, put Repeat on a Legend for all of your spells and abilities, turn gear into units for a turn, and include a spell that takes a unit from your collection. More may come: 5 to 16 January 2027 is Riot's daily preview window.",
      },
      {
        q: "How does Repeat work with Lux's Legend?",
        a: "Repeat is an optional extra cost. If you are United during a showdown, you can pay 2 Energy and 1 Power of any domain as you play a spell or ability, and its instructions run one more time when it resolves. You can choose different targets for the second run, and the card still counts as played once.",
      },
      {
        q: "Is a +1 counter the same as a Buff?",
        a: "The previewed cards don't use the word Buff. A Buff is a counter that a unit can hold only one of. The Legacy cards say to put a +1 Might counter on a unit, and Piltovan Demolisher can enter with several, so they appear to stack. Wait for Riot's Legacy rules before you build around it.",
      },
      {
        q: "When will Riot explain the Legacy mechanics?",
        a: "Riot's preview schedule has an overview article and a dev drop on 4 January 2027, then card previews every day from 5 to 16 January. Pre-Rift events run from 22 to 28 January and the set releases on 29 January 2027.",
      },
    ],
    shop: [
      { label: "Legacy booster boxes on eBay", query: "Riftbound Legacy booster box" },
      { label: "Legacy Champion Decks on eBay", query: "Riftbound Legacy champion deck" },
    ],
    embeds: [
      {
        title: "The Legacy cards this article is about",
        note: "Shown by Riot at Convergence Fest on 13 December 2026. No Legacy single has a store price yet.",
        slugs: [
          "lux-light-of-demacia-lgc-223-239",
          "singed-mad-chemist-lgc-205-239",
          "tryndamere-wrathful-lgc-029-239",
          "upgrade-lgc-214-239",
          "piltovan-demolisher-lgc-095-239",
          "journey-to-the-freljord-lgc-135-239",
        ],
      },
    ],
    browseCta: {
      href: "/sets/legacy",
      label: "Everything known about Legacy →",
      blurb: "The confirmed Legends, every card shown so far, products and dates, updated as Riot reveals more.",
    },
    body: `Riot has shown ten of Riftbound: Legacy's 239 numbered cards with their full text. That is a small sample, but it already includes a new keyword and several cards that want the same strange things: units that fight side by side, counters that stay, and gear that dies on purpose.

This guide takes the mechanics one at a time. The **[card-by-card list is in our Legacy spoilers article](/blog/riftbound-legacy-spoilers-set-6)**, which we update whenever Riot shows more. Here we explain what the text does, and we say clearly where Riot has not answered yet.

## The short version

| Mechanic | Where it is printed | New? | What it does |
| --- | --- | --- | --- |
| **United** | Lux, Light of Demacia | New word | Switches on when a showdown began with two or more friendly units (our reading of the reminder text) |
| **Repeat** | Lux, Light of Demacia | Already in the game | Pay an extra cost, get the effect a second time |
| **+1 Might counters** | Four cards | Not on any Vendetta or Radiance card | Permanently raise a unit's Might, by the look of the text |
| **Gear as units** | Upgrade!!!, Piltovan Demolisher | Grows on Radiance's Orianna | Gear that attacks and defends |
| **Token deaths** | Singed, Mad Chemist | New payoff | Rewards you when your own tokens die |
| **"From your collection"** | Journey to the Freljord | Not on any Vendetta or Radiance card | Fetches a unit from outside the game |

"Not on any Vendetta or Radiance card" means we searched the card text we hold for those two sets and found no match.

## United: fighting in numbers

United appears on one card so far, Lux's new Legend, *Light of Demacia*:

> During a showdown where you or an ally [United], each spell and ability you play has [Repeat] [2][A]. (You may pay the additional cost to repeat its effect if the showdown began with 2+ friendly units.)

Riot has not published a rules entry for United. The bracketed reminder is the best evidence there is, and it says the showdown must have **begun with two or more friendly units**. If that is the whole rule, three things follow.

**You need two units there from the start.** One big unit does not count, however strong it is. A second unit that arrives halfway through would be too late.

**It rewards moving together.** Many decks send one threat to each battlefield, so the opponent has to answer two at once. A United deck would do the opposite: commit two units to one place and get more from its spells there.

**It works in team games.** The text says "you *or an ally*", so a teammate's showdown can switch it on. Radiance already had a card written for two-player teams, *Bushwhack Trap*, and Lux continues that.

What we do not know: whether United can be printed on units as a bonus of its own, whether it still counts after one of the two units dies, and which other cards care. Riot's overview article is due on **4 January 2027**, and that is the most likely place to find out.

## Repeat: pay again, get it again

Repeat is not new, but Lux uses it in a new way. Normally **[Repeat](/keywords/repeat)** is printed on a single spell with its own cost. You pay the extra as you play the card, and its instructions run one more time when it resolves.

Lux hands Repeat to **every spell and ability you play** during a United showdown, at a fixed price of 2 Energy and 1 Power of any domain. Some useful details from the existing Repeat rules:

- The second run can pick **different targets**. A spell that deals 3 damage can hit two units, or the same unit twice.
- The card is still only **played once**. Anything that triggers "when you play a spell" sees one spell.
- You choose whether to pay **as you play the card**, not after you see what happens.

The fixed cost is what makes this interesting. Repeating a cheap spell for 2 Energy and 1 Power costs more than the spell did. Repeating an expensive one is a bargain. A Lux deck may want fewer, bigger spells than spell decks usually play, along with enough units to be United in the first place. Those two needs pull against each other, and that is probably the point of the card.

It also covers abilities, not only spells. Any activated ability you can use in a showdown could be repeated for the same price.

## +1 Might counters

Four of the ten cards shown place a **+1 Might counter**, which makes it the most common effect in the preview so far.

- **Tryndamere, Wrathful** gets one each time he is dealt damage at a battlefield and survives. On the third time in a turn, you also gain a point.
- **Singed, Mad Chemist** gives one to a friendly unit at the end of any turn in which one of your tokens died.
- **Piltovan Demolisher** enters with two for every friendly gear that died that turn.
- **Conflicted Conscript** either takes one for itself or makes a 1 Might Ionian token instead.

If you have played with **[Buff](/keywords/buff)**, this looks familiar, but the wording is different. A unit can only ever hold one Buff counter, so a second Buff does nothing. The Legacy cards never say "Buff", and Demolisher places two counters per gear, so these counters appear to add up. We will confirm that when Riot updates the rules.

Counters matter for another reason: **[Mighty](/keywords/mighty)**. A unit is Mighty while it has 5 or more Might. A 3 Might unit with two counters gets there and stays there, where a bonus that lasts one turn would not.

### Why Tryndamere's third hit is hard to reach

Tryndamere has 8 Might and costs 7. To gain the point he must survive damage **three separate times in one turn** while at a battlefield. One large hit counts once. Small, repeated damage is what he wants, and some of it will need to come from your own cards. He also has **[Ganking](/keywords/ganking)**, so he can move from one battlefield straight to another and take more than one fight.

## Gear that fights, and gear that dies

Heimerdinger's signature spell, *Upgrade!!!*, makes two Scrap tokens and then turns any number of your gear into 3 Might units for the turn. Radiance hinted at this with *Orianna, Lady of Clockwork*, who turns one gear at a time into a unit. *Upgrade!!!* does your whole board at once.

At six Energy, the count matters:

| Gear you had before | Units after Upgrade!!! | Total Might |
| --- | --- | --- |
| 0 | 2 (the two Scrap tokens) | 6 |
| 2 | 4 | 12 |
| 4 | 6 | 18 |

The two Scrap tokens can also be killed at Reaction speed to **[add](/keywords/add)** 1 Energy each. So you can attack with them, or cash them in, or do both in that order if they survive.

*Piltovan Demolisher* is the payoff on the other side. It is a 13 Might gear unit that costs 13, can be played to any battlefield, and has **[Deflect 3](/keywords/deflect)**, which means opponents pay 3 extra Power to target it. Two Scrap tokens killed that turn would bring it in at 17 Might, while the Energy they add pays for a little of its cost. The catch is printed on the card: it cannot move from battlefields.

## Tokens that are worth more dead

*Singed, Mad Chemist* asks for one friendly token to die each turn. In return, one of your units grows. It triggers at the end of **each** turn, not only yours, so a token that dies while defending counts too.

Three things we have seen feed him: Scrap tokens, the Ionian token from *Conflicted Conscript*, and Radiance's Bomb tokens, which are gear and are meant to blow up. His domains are Fury and Mind. We go through the whole card in **[our guide to Singed's Legend](/blog/riftbound-singed-legend-mad-chemist)**.

## "From your collection"

*Journey to the Freljord* costs 2 and reads: "Reveal a Mighty unit from your collection that's within your Domains. Put it into your hand."

Your collection is not your deck. At a kitchen table the meaning is simple: any unit you own with 5 or more Might in the right domains. **At a tournament it is an open question.** Other card games usually limit this kind of effect to a sideboard or a list that you register before the event. Riot has not said which way it will go, so do not buy cards for it yet.

## Small wording changes to know

Legacy also changes how cards are written. "When you play me" becomes **"When I enter"**, as on *Scaled Snapper* and *Backwoods Ascetic*. The word "create" replaces "play" for tokens. An arrow now separates the trigger from the effect. We cover those, and the new Legend-or-Battlefield pack slot, in **[Legacy's pack and wording changes](/blog/riftbound-legacy-pack-changes-and-card-templating)**.

One of these may matter for play. If a token is created and not played, cards that count what you "played" this turn might no longer see it. Riot has not confirmed that, so treat it as a question to watch.

## What this means for draft

Riot says Legacy is the first Riftbound set designed for drafting, with lower-rarity "signpost" cards that show what each colour pair wants to do. Two of the commons shown fit that. *Conflicted Conscript* gives you a choice of a bigger body or a second one, and *Scaled Snapper* answers gear, which is worth more in a set where gear fights.

If United turns up on commons too, the simple advice for your first Pre-Rift would be to take cheap units and keep them in pairs. That is a guess until we see more cards.

## What to watch, and when

| Date | What happens |
| --- | --- |
| 4 January 2027 | Riot's overview article and dev drop: the likely home of the United rules |
| 5 to 16 January | Daily previews, added to the Card Gallery at 5pm Pacific |
| 22 to 28 January | Pre-Rift events at stores |
| 29 January | Release day |

Nothing here is a reason to rush into singles, because no Legacy single has a store price yet. If you already know that you want sealed product, **[our Legacy pre-order page](/legacy-preorders)** lists the open stores in your market, and **[Legacy booster box or Vault Bundle](/blog/riftbound-legacy-booster-box-vs-vault-bundle)** helps you choose which one.

## How we wrote this

Card text comes from the images Riot showed at Convergence Fest on 13 December 2026. Dates are from Riot's Legacy Preview Season announcement of 18 December. Where we interpret a card, we say so. When the official rules differ from our reading, we will correct this page and say what changed.`,
  },
  {
    slug: "riftbound-legacy-booster-box-vs-vault-bundle",
    category: "blog",
    title: "Legacy Booster Box, Vault Bundle or Champion Deck: Which to Pre-Order",
    seoTitle: "Riftbound Legacy Booster Box vs Vault Bundle: Which to Buy",
    excerpt:
      "Legacy pre-orders compared on 22 December: a box is US$5.42 a pack, a Vault Bundle US$5.83 with 36 runes, a Champion Deck US$19.99. Which one suits you.",
    author: "RiftCompare",
    date: DAY,
    readMins: 8,
    tags: ["legacy", "preorders", "sealed", "prices", "buying"],
    hero: {
      src: "/blog/riftbound-legacy-key-art.jpg",
      alt: "Riftbound: Legacy official key art, four champions in stained-glass regional panels around the Legacy logo",
    },
    summary: [
      "**Most packs for the money: the booster box.** 24 packs from US$129.99 at an open store, or US$5.42 a pack. It is the cheaper of the two per pack in all six markets we track.",
      "**The Vault Bundle is closer than it looks.** At US$34.99 for 6 packs it is US$5.83 a pack, and it adds 36 runes, four foil promo tokens and a storage box.",
      "**Want to play on release day? The Champion Deck.** From US$19.99 you get a ready-to-play deck, a paper playmat, a deck box and one Legacy pack.",
      "**Skip the case.** The one open US case costs US$70 more than six single boxes from the cheapest store.",
      "Prices are from **22 December 2026**. Today's are on **[Legacy pre-order prices](/legacy-preorders)**.",
    ],
    faq: [
      {
        q: "Is a Legacy booster box or a Vault Bundle better value?",
        a: "For packs alone, the booster box. On 22 December 2026 the cheapest open US pre-orders were US$129.99 for a 24-pack box (US$5.42 a pack) and US$34.99 for a 6-pack Vault Bundle (US$5.83 a pack). The Vault also has 36 basic runes, four foil promo tokens and a storage box, so it can be the better buy if you need runes.",
      },
      {
        q: "How many packs are in a Riftbound Legacy booster box?",
        a: "24 packs of 14 cards. A Vault Bundle has 6 packs, and a Champion Deck comes with 1.",
      },
      {
        q: "What comes in a Legacy Champion Deck?",
        a: "A ready-to-play deck built around one champion (Tryndamere, Ashe, Lux or Garen), a paper playmat, a deck box and one Legacy booster pack. Each is sold separately, from about US$19.99 at US stores on 22 December 2026.",
      },
      {
        q: "Should I pre-order Legacy now or wait?",
        a: "Pre-order now if you want it on release day and a store near MSRP is open. Half of the US stores listing a Legacy box were closed on 22 December. If you don't mind waiting, compare again after release: nobody can promise which way the price will go.",
      },
      {
        q: "Is a case of Legacy cheaper per box?",
        a: "Not at the stores we track. On 22 December 2026 the open US case of six boxes was US$849.99, against US$779.94 for six single boxes at US$129.99. In the eurozone the cheapest case was exactly the price of six boxes, €714.",
      },
    ],
    shop: [
      { label: "Legacy booster boxes on eBay", query: "Riftbound Legacy booster box" },
      { label: "Legacy Vault Bundles on eBay", query: "Riftbound Legacy vault bundle" },
      { label: "Legacy Champion Decks on eBay", query: "Riftbound Legacy champion deck" },
    ],
    browseCta: {
      href: "/legacy-preorders",
      label: "See today's Legacy pre-orders →",
      blurb: "Every tracked store that is open in your market, cheapest first, in your own currency.",
    },
    body: `Riftbound: Legacy releases on **29 January 2027**, and there are three ways to pre-order it: a booster box, a Vault Bundle or a Champion Deck. They suit different people, and the gap between a box and a Vault is smaller than the sticker prices suggest.

This guide helps you pick the product. For the live list of stores, use **[Legacy pre-order prices](/legacy-preorders)**.

## The quick answer

| If you want to… | Pre-order | Cheapest open US store, 22 December |
| --- | --- | --- |
| Open lots of packs, or share them with friends | **Booster box** | US$129.99 |
| Try the set and get runes and storage | **Vault Bundle** | US$34.99 |
| Play a finished deck on release day | **Champion Deck** | US$19.99 |
| Learn the game with someone else | **Proving Grounds 2nd Edition** (19 February) | US$49.99 |
| Get one particular card | **None of them.** Buy the single after release | n/a |

## What is in each one

| | Booster box | Vault Bundle | Champion Deck |
| --- | --- | --- | --- |
| **Legacy packs** | 24 | 6 | 1 |
| **Cards per pack** | 14 | 14 | 14 |
| **Playable deck** | No | No | Yes |
| **Runes** | Those in the packs | 36 basic runes as well | Those the deck needs |
| **Extras** | None | 4 full-art foil promo tokens, storage box | Paper playmat, deck box |
| **US MSRP** | US$120 | US$34.99 | Not published |

Legacy's packs are also different inside. One Common is replaced by a slot that is always a Legend or a Battlefield, at roughly even odds. A six-pack Vault should therefore give you around three of each, and a box around twelve. **[How Legacy packs change](/blog/riftbound-legacy-pack-changes-and-card-templating)** explains that slot.

## Price per pack in every market

These are the cheapest **open** store pre-orders on 22 December 2026, before shipping and in the store's own currency. eBay, TCGplayer, Cardmarket and Amazon are left out.

| Market | Booster box | Per pack | Vault Bundle | Per pack |
| --- | --- | --- | --- | --- |
| **United States** | US$129.99 | **US$5.42** | US$34.99 | US$5.83 |
| **United Kingdom** | £104.95 | **£4.37** | £31.50 | £5.25 |
| **Canada** | C$169.95 | **C$7.08** | C$44.99 | C$7.50 |
| **Eurozone** | €119.00 | **€4.96** | €33.90 | €5.65 |
| **Australia** | A$200.00 | **A$8.33** | A$55.00 | A$9.17 |
| **Singapore** | S$180.00 | **S$7.50** | S$60.00 | S$10.00 |

Each product has its own page with every store's price: **[Legacy booster box](/sealed/lgc-booster-box)** and **[Legacy Vault Bundle](/sealed/lgc-bundle)**.

The box wins per pack everywhere. In the US and Canada, though, it only wins by about 40 cents a pack.

## Four Vaults or one box?

Four Vault Bundles hold 24 packs, the same as a box. That makes the comparison easy: how much extra do four Vaults cost, and is what comes with them worth it to you?

| Market | One box | Four Vaults | Extra for the Vaults |
| --- | --- | --- | --- |
| **United States** | US$129.99 | US$139.96 | US$9.97 |
| **United Kingdom** | £104.95 | £126.00 | £21.05 |
| **Canada** | C$169.95 | C$179.96 | C$10.01 |
| **Eurozone** | €119.00 | €135.60 | €16.60 |
| **Australia** | A$200.00 | A$220.00 | A$20.00 |
| **Singapore** | S$180.00 | S$240.00 | S$60.00 |

For the extra you would get 144 basic runes, 16 foil tokens and four storage boxes. Nobody needs all of that, but four friends who each want a storage box and a set of runes might. In the US and Canada, a group of four could take one Vault each for very little more than splitting a box.

**One warning about the US figure.** Only one US store was open at US$34.99. The next was US$39.99, which makes four Vaults US$159.96, or about US$30 more than a box. If the cheapest store has closed by the time you look, buy the box.

## Which one is right for you?

### The booster box

A box makes sense when you want a lot of packs. It suits:

- **A group.** Four players get six packs each, enough for a sealed game night.
- **Anyone building a collection.** 24 packs hold 336 cards, so you get several copies of many Commons.
- **Draft.** Legacy is the first Riftbound set that Riot designed for drafting.

It does not suit anyone chasing one card. We have no pull rates for Legacy, so we will not guess at your chances.

### The Vault Bundle

This is the one to choose for a first look at the set, or for a present. If you are new to Riftbound, the 36 runes are useful, because every deck needs them. If you already have a drawer full of runes, a box or loose packs will do more for you.

### The Champion Deck

Tryndamere, Ashe, Lux and Garen each have one. It is the only Legacy product you can open and play straight away, and at about US$20 it is also the cheapest. Two decks and two friends make a full evening for around US$40.

US stores were asking US$19.99 for any of the four, UK stores £19.95, eurozone stores €19.90 and Canadian stores C$24.95. **[Our Champion Deck guide](/blog/riftbound-legacy-champion-decks)** covers the four champions and helps you pick.

### What about loose packs?

A few stores already list single Legacy packs. In the US, one asked **US$4.99**, which is less than a pack costs in a box. The next was US$5.99. For three or four packs, that is the cheapest way in. For a whole box's worth it would come to US$119.76, but check the store's limit per customer and whether the packs come from a sealed display. In Canada a pack was C$7.99 and in Australia A$9.99, both more than a pack costs in a box. No tracked UK or eurozone store had one open.

## Sets and cases: bigger is not always cheaper

It is natural to expect a discount for buying more. For Legacy pre-orders it mostly is not there.

- **A case of six boxes.** The open US case was US$849.99, against US$779.94 for six single boxes. Canada's was C$1,199.99 against C$1,019.70. In the eurozone the case was €714, exactly six times the single price.
- **A set of all four Champion Decks.** In Canada the set was C$89.94, about C$10 less than four single decks. In the US the only open set was US$149.99, when four singles at US$19.99 come to US$79.96.

Always multiply the single price before you buy the big box. Six single boxes may ship in more than one parcel, so count delivery as well.

## Before you pre-order

1. **Check that the store is really open.** Of 18 US stores listing a Legacy box, 9 were closed to orders. In the UK it was 4 of 8, and in Canada 11 of 27.
2. **Ask when you will be charged.** Some stores charge at once and others when the box ships. It is in the store's pre-order terms.
3. **Ask what happens if they are cut short.** A store can receive fewer boxes than it sold. Good ones say in advance whether they refund you or make you wait for the next delivery.
4. **Add the shipping.** On a US$19.99 deck, delivery can cost more than the difference between two stores.
5. **Compare with MSRP.** A Legacy box has a US MSRP of US$120 and a Vault US$34.99. The cheapest open box is about US$10 over, and the cheapest Vault is at MSRP.

## Now, or after release?

We do not predict prices, but we can tell you what happened last time. Radiance boxes have the same US$120 MSRP, and on 17 December the cheapest US store asked **US$84.95**. That is one set, and Legacy may behave differently: it has the largest run of Showcase cards so far and a new draft format.

So the choice is about you. If you want to play in the first week, a pre-order near MSRP does that. If you mostly want the packs and do not mind when, there is no harm in looking again in February. **[Radiance's Vault and box compared](/guides/riftbound-radiance-vault-bundle-vs-booster-box)** has today's alternative if you want something to open now.

## If you are not sure yet

Riot has shown only ten of the 239 numbered cards with full text. Daily previews run from 5 to 16 January, so you can wait for those and still order before release, as long as your store stays open. **[Legacy's mechanics explained](/blog/riftbound-legacy-mechanics-explained)** covers what the first cards do, and **[Where to buy Legacy](/blog/where-to-buy-riftbound-legacy)** lists the kinds of store to try in each country.

## How we compared

We took the cheapest store pre-order that was open in RiftCompare's data on 22 December 2026 at 02:26 UTC and left out the marketplaces. Contents and MSRPs come from Riot's announcement of its 2027 products and the US distributor's sheet. Per-pack figures are the price divided by the number of packs, rounded to the cent, with no value given to the extras. Prices and stock change every day, so check the live page before you order.`,
  },
];
