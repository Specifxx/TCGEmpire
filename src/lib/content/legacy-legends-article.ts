// The Legends of Legacy (2026-12-26, owner: "All the legends for riftbound legacy have been leaked so we need to research
// it and make a blog post with real images"). The page docs/legacy planned since 9 Dec for the day Legend cards were out.
//
// WHAT IS A LEAK AND WHAT IS NOT. Lux and Singed were shown by Riot. The other five are photographs of oversized store
// display cards, seen by us in Mindwarp's YouTube video of 24 Dec 2026 (6IZ7766JixE); we could not find who took them. They
// live only here: never in lib/reveals/legacy-reveals.json, the catalogue or LEGACY_LEGENDS_CONFIRMED until Riot shows them.
// No source shows all twelve: Ashe and Garen are names only and three are unnamed. When Riot shows a card, replace its photo
// and its label here, and correct the text.
//
// The domain pattern is ours: Origins, Spiritforged and Unleashed each have twelve Legends, one per domain pair, numbered in
// the same order. Five readable Legacy numbers and Heimerdinger's last two digits all land where that order puts them.
import type { Article } from "../articles";

const DAY = "2026-12-26";

export const LEGACY_LEGENDS_ARTICLES: Article[] = [
  {
    slug: "riftbound-legacy-legends",
    category: "guide",
    title: "Riftbound Legacy Legends: 5 Leaked, 2 Official",
    seoTitle: "Riftbound Legacy Legends: 5 Leaked Cards, All 12 Slots",
    excerpt:
      "Photos and text of five leaked Riftbound Legacy Legends: Karma, Vladimir, Illaoi, Heimerdinger and Tryndamere, plus what is known of all twelve.",
    author: "RiftCompare",
    date: DAY,
    readMins: 8,
    tags: ["legacy", "legends", "leaks", "spoilers", "news", "deckbuilding"],
    hero: {
      src: "/legacy-legends/flat/vladimir-crimson-reaper-600.jpg",
      alt: "Leaked photo of a store display card: Vladimir, Crimson Reaper, a Riftbound Legacy Legend",
    },
    summary: [
      "**Five Legacy Legends leaked on 24 December 2026:** Karma, Vladimir, Illaoi, Heimerdinger and Tryndamere, in photos of oversized store display cards. **Riot has not confirmed them.**",
      "**Two are official:** Lux, Light of Demacia and Singed, Mad Chemist, both shown at Convergence Fest on 13 December.",
      "**That makes seven of twelve.** Ashe and Garen are named but have no card yet, and three Legends have no name.",
      "**The card numbers hint at the missing three.** If Legacy is numbered like earlier twelve-Legend sets, all three use Chaos.",
      "**Before you buy:** the display cards say they \"may not reflect\" final card details. Wait for Riot's previews, 5 to 16 January 2027, before you buy singles for these decks.",
    ],
    faq: [
      {
        q: "Have all the Riftbound Legacy Legends been leaked?",
        a: "No. As of 26 December 2026 we have found cards for seven of the twelve: five leaked (Karma, Vladimir, Illaoi, Heimerdinger, Tryndamere) and two shown by Riot (Lux, Singed). Riot has also named Ashe and Garen, without their cards. The last three have not been named.",
      },
      {
        q: "Are the leaked Legacy Legends real?",
        a: "They look like the oversized display cards that stores receive, and their domains and numbers fit what Riot has already said and shown. But Riot has not confirmed them, and the cards themselves say the sample may not reflect actual card details. Treat the wording as provisional.",
      },
      {
        q: "Who are the twelve Legends in Riftbound Legacy?",
        a: "Nine are named: Ashe, Garen, Heimerdinger, Illaoi, Karma, Lux, Singed, Tryndamere and Vladimir. Riot has not named the other three.",
      },
      {
        q: "Which Legacy Legends come in a ready-made deck?",
        a: "Tryndamere, Ashe, Lux and Garen each lead a Legacy Champion Deck, out with the set on 29 January 2027. Heimerdinger, Karma, Vladimir and Illaoi are the four decks in Proving Grounds 2nd Edition, out on 19 February 2027. Singed is in neither.",
      },
      {
        q: "When will Riot reveal the rest?",
        a: "Riot's schedule has an overview article on 4 January 2027 and new cards every day from 5 to 16 January. Legacy releases on 29 January 2027.",
      },
    ],
    shop: [
      { label: "Legacy booster boxes on eBay", query: "Riftbound Legacy booster box" },
      { label: "Legacy Champion Decks on eBay", query: "Riftbound Legacy champion deck" },
      { label: "Proving Grounds 2nd Edition on eBay", query: "Riftbound Proving Grounds 2nd Edition" },
    ],
    embeds: [
      {
        title: "Cards already shown or printed that fit these Legends",
        note: "Legacy cards have no store price yet. The others are out now, with today's cheapest listing in your market.",
        slugs: [
          "up-from-the-deep-ven-100",
          "illaoi-prophet-of-the-great-kraken-ven-109",
          "tryndamere-wrathful-lgc-029-239",
          "avalanche-rad-079-167",
          "upgrade-lgc-214-239",
          "zed-from-the-shadows-ven-023",
          "lux-light-of-demacia-lgc-223-239",
          "singed-mad-chemist-lgc-205-239",
        ],
      },
    ],
    browseCta: {
      href: "/legacy-preorders",
      label: "Compare Legacy pre-orders →",
      blurb: "Booster boxes, Champion Decks and Proving Grounds 2nd Edition at the stores we track, cheapest first.",
    },
    body: `Legacy, Riftbound's sixth set, has **twelve Legends** and arrives on **29 January 2027**. Riot has shown two of them. On 24 December, photos of five more began to spread: Karma, Vladimir, Illaoi, Heimerdinger and Tryndamere.

You may have read that every Legend has leaked. We could not find that. Here is each card we did find, what it says, and what is still missing.

## All twelve Legends at a glance

| Legend | Title | Domains | Status |
| --- | --- | --- | --- |
| **Singed** | Mad Chemist | Fury, Mind | Official |
| **Lux** | Light of Demacia | Mind, Order | Official |
| **Tryndamere** | Barbarian King | Fury, Body | Leaked |
| **Vladimir** | Crimson Reaper | Fury, Order | Leaked |
| **Heimerdinger** | Revered Inventor | Calm, Mind | Leaked |
| **Karma** | Enlightened One | Calm, Order | Leaked |
| **Illaoi** | Kraken Priestess | Body, Chaos | Leaked |
| **Ashe** | Not shown | Calm, Body (reported) | Named only |
| **Garen** | Not shown | Body, Order (reported) | Named only |
| **Three more** | Unknown | Unknown | Not named |

"Official" means that Riot showed the card in public. "Leaked" means a photo that Riot has not confirmed. Ashe's and Garen's domains come from community reports, not from a card.

## Where the photos come from

The five photos show **oversized cards made for store displays**. Each one prints the same small line: "For display purposes only. This sample may not reflect actual foiling or card details." So even if they are genuine, the final cards could differ.

We took these pictures from [Mindwarp's video on YouTube](https://www.youtube.com/watch?v=6IZ7766JixE), published on 24 December, which goes through all five. We could not find who first took the photos. If they are yours, tell us and we will credit you or take them down.

Two things make them look plausible. The four from Proving Grounds 2nd Edition match the domains on the back of that box. And the numbers fit: Illaoi's card reads LGC 225, Karma's 219/239 and Vladimir's 211/239, in the same run as the official Singed (205/239) and Lux (223/239).

We write the symbols as words below: Might, Energy, Power, exhaust.

## Karma, Enlightened One

![Leaked store display card, not confirmed by Riot: Karma, Enlightened One (Calm and Order, 219/239). Photo via Mindwarp on YouTube](/legacy-legends/flat/karma-enlightened-one-600.jpg)

> At the end of your turn → Ready up to 1 rune for each card type you've played and/or created this turn. (Unit, gear, and spell are types.)

Karma costs nothing to use and never exhausts. Play any one card and you ready a rune. Play a unit and a spell and you ready two. All three types give you three.

The word to notice is **created**. A spell that makes a unit token covers two types with one card. Runes that are ready on your opponent's turn pay for Reactions, so this suits a deck that likes to hold something back.

**What to look for:** cheap gear, and spells that create tokens. The hard part is reaching all three types every turn without running out of cards.

## Vladimir, Crimson Reaper

![Leaked store display card, not confirmed by Riot: Vladimir, Crimson Reaper (Fury and Order, 211/239). Photo via Mindwarp on YouTube](/legacy-legends/flat/vladimir-crimson-reaper-600.jpg)

> Exhaust, Kill a friendly unit: Put a +1 Might counter on a unit.

> 3 Energy, 1 Power of any domain, Exhaust, Kill a friendly **Mighty** unit: Put five +1 Might counters on a unit.

Vladimir has never had a Riftbound card before. He turns your own units into counters. The first ability is free, so a token with no Might becomes a permanent +1. The second needs a [Mighty](/keywords/mighty) unit, one with 5 or more Might, and moves five counters onto something else.

Both abilities exhaust him, so expect **one kill per turn**. That makes the fodder matter more than the counter: units that have already done their job, or that do something when they die.

**What to look for:** *Zed, From the Shadows* brings a 0 Might Shadow Clone with him if you discard a card, and that is exactly the kind of unit you want to give up.

## Illaoi, Kraken Priestess

![Leaked store display card, not confirmed by Riot: Illaoi, Kraken Priestess (Body and Chaos, LGC 225). Photo via Mindwarp on YouTube](/legacy-legends/flat/illaoi-kraken-priestess-600.jpg)

> When you play a card from anywhere other than your hand, you may exhaust me to → Create a 1 Might Bilgewater Tentacle unit token.

> 2 Energy, 1 Power of any domain, Exhaust: Give token units you control +1 Might…

The photo cuts off the end of the last line. It appears to say "this turn", but we cannot read it in full.

One card already does what she wants. *Up from the Deep* costs 3 and plays two Tentacles. Later you can play it again **from your trash** for its Flow cost of 3, and by our reading that second time also triggers Illaoi. That is five Tentacles from one card and 6 Energy.

Her earlier champion card, *Illaoi, Prophet of the Great Kraken*, brings a Tentacle when you play her and gains Might for every token unit you control. Played from the Champion Zone, she is a card that did not come from your hand, so she should trigger the Legend too.

**What to look for:** cards with [Flow](/keywords/flow). Both abilities exhaust her, so on most turns you choose between one more Tentacle and a bigger board.

## Heimerdinger, Revered Inventor

![Leaked store display card, not confirmed by Riot: Heimerdinger, Revered Inventor (Calm and Mind). Photo via Mindwarp on YouTube](/legacy-legends/flat/heimerdinger-revered-inventor-600.jpg)

> 2 Energy, Exhaust: Create a Scrap gear token exhausted. (It has "**Reaction**, Exhaust, Kill this: **Add** 1 Energy.")

On its own this is slow. You pay 2 Energy for a token that gives 1 back later. The point is to own a pile of gear.

His signature spell, *Upgrade!!!*, is official, and it explains the Legend. It makes two Scrap, then turns any number of your gear into 3 Might units for the turn. Use Heimerdinger on two earlier turns and the spell has two more bodies, which is **6 extra Might**. *Piltovan Demolisher*, also official, gains two counters for each friendly gear that died that turn.

**What to look for:** gear that is useful before it fights. [Our guide to Legacy's mechanics](/blog/riftbound-legacy-mechanics-explained) has the maths for *Upgrade!!!*.

## Tryndamere, Barbarian King

![Leaked store display card, not confirmed by Riot: Tryndamere, Barbarian King (Fury and Body). Photo via Mindwarp on YouTube](/legacy-legends/flat/tryndamere-barbarian-king-600.jpg)

> When one or more friendly units are dealt non-combat damage and survive, you may exhaust me to → Put a +1 Might counter on each of them.

> When you conquer → Ready me.

This one wants you to **hurt your own units**. The damage must come from outside combat, and the unit must live. One spell that hits several of your units grows all the survivors at once. Take a battlefield and he is ready to do it again.

It pairs with the official *Tryndamere, Wrathful*, who already grows whenever he survives damage at a battlefield. One small hit there would give him two counters: his own and the Legend's.

**What to look for:** cheap damage that hits everything. *Avalanche* deals 3 to all units in bases, so your bigger units would live and grow.

## The two official Legends

**Singed, Mad Chemist** puts a +1 Might counter on a friendly unit at the end of any turn in which a friendly token died. [Our Singed guide](/blog/riftbound-singed-legend-mad-chemist) covers the cards that feed him.

**Lux, Light of Demacia** gives your spells and abilities [Repeat](/keywords/repeat) for 2 Energy and 1 Power during a showdown where you or an ally is United. United is a new word, and Riot has not published its rules.

## What the numbers say about the missing three

This part is our own reading, not a leak.

Origins, Spiritforged and Unleashed also have twelve Legends each. All three sets use the **same twelve domain pairs, numbered in the same order**. If Legacy does the same, starting from Singed at 205, the list looks like this:

| Number | Domains | Legend |
| --- | --- | --- |
| 205 | Fury, Mind | Singed |
| 207 | Fury, Body | Tryndamere |
| **209** | **Fury, Chaos** | **Unknown** |
| 211 | Fury, Order | Vladimir |
| 213 | Calm, Mind | Heimerdinger |
| 215 | Calm, Body | Ashe |
| **217** | **Calm, Chaos** | **Unknown** |
| 219 | Calm, Order | Karma |
| **221** | **Mind, Chaos** | **Unknown** |
| 223 | Mind, Order | Lux |
| 225 | Body, Chaos | Illaoi |
| 227 | Body, Order | Garen |

Every number we can read lands in its expected place: 205, 211, 219, 223 and 225. Heimerdinger's photo cuts off the first digit, but "13/239" fits 213. We could not read Tryndamere's, and Ashe and Garen are placed by their reported domains.

So the three unnamed Legends would all be **Chaos** Legends. Hwei and Rell are popular guesses in the community, but no card has been shown for either, and we have not added them.

## Which product has your Legend

| Legend | Ready-made deck | Out |
| --- | --- | --- |
| Tryndamere, Ashe, Lux, Garen | Legacy Champion Deck, one each | 29 January 2027 |
| Heimerdinger, Karma, Vladimir, Illaoi | Proving Grounds 2nd Edition, all four in one box, US$40 | 19 February 2027 |
| Singed and the three unnamed | No deck announced | Legacy boosters, 29 January 2027 |

If you want one of the Proving Grounds four, that box is the simplest way to get the Legend. Riot says every card in it can also be found in booster packs, and these display cards carry Legacy numbers, so you should be able to open or buy the single from release day, three weeks before the box.

**Should you buy anything now?** A sealed pre-order does not depend on this leak, so compare [Legacy pre-order prices](/legacy-preorders) as you normally would. Singles are different. Older cards can jump when a new Legend makes them useful, and these texts could still change. If you want to be early, stay with cheap cards you would be happy to own anyway. [What each deck holds](/blog/riftbound-legacy-champion-decks) is on its own page.

## What happens next

Riot's overview article is due on 4 January 2027, and new cards follow every day from 5 to 16 January. As each Legend is confirmed, we will replace the photo here with the official card and correct any wording that changed. Every card that Riot or a preview partner has shown is on [the Legacy spoilers page](/blog/riftbound-legacy-spoilers-set-6). The [Legacy card gallery](/sets/legacy/gallery) shows all of them large, official and leaked, each labelled.`,
  },
];
