# Keyword → URL Ownership Map

Purpose: one owner URL per search intent, so future content has a clear home and
doesn't accidentally compete with an existing page. When adding new content,
check this file first; when a query doesn't fit an existing cluster, add a new
row rather than letting two pages drift onto the same intent.

Legend: **Primary** = the page that should rank / gets internal-link weight for
that query. **Secondary** = a page that legitimately also touches the topic but
should NOT compete for the primary query (usually via a different angle, or an
explicit link up/down to the primary).

## Card & champion intent


> **2026-10-27:** six posts were folded into one page each and set galleries canonicalise to their set page (DECISIONS.md, "Competing pages folded" and "One page per set in Google"). Rows naming those posts as owners now mean the page they redirect to. Google did not keep to one-intent-per-page splits; prefer one strong page per topic.

| Query pattern | Primary URL | Secondary (different angle) |
|---|---|---|
| `<card name> riftbound` | `/card/<slug>` | — |
| `<card name> price` | `/card/<slug>` | — |
| `<card short name> signature\|overnumbered\|promo\|alt art [riftbound]` (e.g. `shen signature riftbound`, `akali overnumbered`) | `/card/<slug>` **of that exact printing** — every printing is its own row and its own page; the title, subtitle, About opening, Product `additionalProperty` and breadcrumb all name the printing, and only that page does | `/cards/printing/<x>` for the whole shelf; `/guides/riftbound-variant-glossary` for "what is a Signature?" |
| `<community nickname> [riftbound]` (e.g. `armpit shen`, 711 impr/28d at pos 5.9) | `/card/<slug>` via `lib/content/card-aliases.ts` — the nickname is in the meta description, in visible "Also known as" copy and in Product `alternateName`, and on-site search resolves it | the blog/guide that coined it may still rank; it answers "why is it called that", not "what does it cost" |
| `<champion> legend [riftbound]` (e.g. `kennen legend riftbound`) | `/card/<slug>` of that champion's **Legend printing** — `type` is a real column and a Legend is the one card a deck is built around, so the title, the card-details table and the About opening all name it | `/cards/type/legend` for the whole shelf; `/champions/<slug>` for every printing of that champion |
| `<rarity\|domain> <type> riftbound` (e.g. `epic fury spell`) | `/cards/type/<type>` — a shelf query, not a card query. The search box resolves the same phrase to the same filters | the individual `/card/<slug>` pages rank incidentally on their own attributes |
| `<champion> riftbound`, `<champion> riftbound cards` | `/champions/<slug>` | `/card/<slug>` for each individual printing |
| `<champion> deck riftbound`, `riftbound <champion> deck` | `/champions/<slug>` — every printing priced; it no longer claims a decklist (the meta-deck dataset was removed 2026-09-12, see DECISIONS.md) | `/deck` (pricer) for a custom build; `/guides/riftbound-deck-archetypes-guide` for "which kind of deck" |
| `riftbound deck builder`, `riftbound deck price`, `riftbound deck cost` | `/deck` (deck pricer/builder) | `/decks` for published lists |
| `riftbound decks`, `riftbound decklists`, `<champion> decks riftbound` | `/decks` (player-published deck library, 2026-09-26) and `/decks/legend/<champion>` per legend; each `/decks/<slug>` owns its own deck ("{Legend} deck — US$X to build"). Player-published only — this does not change the unowned meta/tier-list row below | `/deck` (build/price your own); `/guides/riftbound-deck-archetypes-guide`, `/guides/budget-riftbound-decks` |
| `riftbound meta decks`, `riftbound tier list`, `best riftbound decks`, `<champion> decklist` | **Deliberately unowned.** No licensed machine-readable source exists (riftdecks/riftools ToS + Cloudflare; Piltover Archive forbids automated/commercial use; TopDeck.gg needs a key). Do not build a page for this intent until one does | `/guides/riftbound-deck-archetypes-guide` may rank incidentally; keep it count-free |

## Mechanic / keyword intent (see Task 4 precedent already shipped)

| Query pattern | Primary URL | Secondary |
|---|---|---|
| `riftbound <mechanic> explained`, `what is <mechanic> in riftbound` | `/guides/riftbound-<mechanic>-explained` | `/keywords/<mechanic>` links up to it |
| `riftbound <mechanic>` (reference/glossary intent), `<mechanic> riftbound cards` | `/keywords/<mechanic>` | Guide links down to it for the live card list |
| **Only 3 of 30 known keywords have this pair today: empower, flow, burn.** The other 27 in `ALL_KEYWORD_NAMES` (`lib/keywords.ts`) have NO verified rules text and NO page — do not draft one without a verified source (see backlog item 19). |

## Set / product-line intent

| Query pattern | Primary URL | Secondary |
|---|---|---|
| `riftbound <set name>`, `riftbound <set name> prices` | `/sets/<slug>` | — |
| `riftbound <set> card list` | `/guides/riftbound-<set>-card-list` (exists for Vendetta only today — `riftbound-vendetta-card-list`). For the older sets the owner is the `whats-in-the-riftbound-<set>-set` breakdown guide instead: Origins, Spirit Forged and Unleashed all exist (backlog item 10, closed 2026-09-10); Proving Grounds is covered inside `riftbound-sets-in-order` | `every-riftbound-<set>-card-revealed` blog gallery post (Vendetta only today) — the two are DIFFERENT angles (checklist guide vs. embedded live gallery), keep both when both exist |
| `riftbound card list` (no set named) | `/browse` — the card database IS the card list. Its `<title>` and H1 both read "Riftbound Card List" as of 2026-09-17 | `/cards` (browse by type/rarity/printing) and `/guides/riftbound-sets-in-order` (which SETS exist) are different questions and must not retitle onto this phrase. **This row previously said `/guides/riftbound-card-list`, "not yet built, backlog item 12"** — stale twice over: item 12 was closed 2026-08-13 by shipping `riftbound-sets-in-order`, and that guide answers set-list intent, not card-list intent, so the query was left genuinely unowned in the meantime |
| `every riftbound card`, `all riftbound cards`, `riftbound card index`, `full riftbound card list` | `/cards/all` — the flat HTML index of all ~1,431 printings, grouped by set, one anchor per card page. Added 2026-09-17 as a crawl path, not a ranking play: every other surface caps what it renders (facets at 60 tiles, galleries at 500, set pages at 100/page) | `/browse` owns `riftbound card list` (see the row above) and `/cards` owns the facet index, so **this page deliberately titles on "Complete A-Z Index" rather than "Card List"** — the phrase is spoken for. Secondary intent here is the crawler's, not a visitor's |
| `riftbound roadmap` | `/blog/riftbound-2027-set-roadmap` (exists — corrects the slug this file previously guessed at) | — |
| `riftbound neeko`, `neeko riftbound card`, `riftbound neeko spoiler`, `neeko blending in` | `/blog/riftbound-neeko-blending-in-spoiler` (added 2026-09-19, the day the card was photographed) — the **reveal** intent: what the card does, and what its 167/167 collector number settles about the set's size | `/card/neeko-blending-in-rad-167-167` keeps `neeko riftbound price` per this file's standing `<card name> price` rule, and `/champions/neeko` keeps `<champion> riftbound` once it has more than one printing. The post links down to both rather than competing with them. **This row is for the reveal, not the card** — when Radiance ships and the card has a real price history, the card page is primary for anything price-shaped and this post must not retitle toward it |
| `riftbound ksante`, `ksante riftbound card`, `riftbound ksante spoiler`, `ksante radiance`, `pride of nazumah`, `ntofo strikes` | `/blog/riftbound-ksante-radiance-spoiler` (added 2026-09-25, the day K'Sante's first cards surfaced as Preview Season opened) — the **reveal** intent for K'Sante's game debut: his Legend (Pride of Nazumah) and signature spell (Ntofo Strikes), what they do, and the Shield-to-offense archetype. A SIBLING to the HEARTSTEEL post per this file's band-not-set rule, not a rewrite of it | Title omits "Radiance" to clear the radiance+spoiler title guard (`tests/radiance-spoiler-tracker.test.ts`). `/blog/riftbound-heartsteel-cards` keeps the BAND / skin-line intent and now links down to this post for the base cards; `/card/pride-of-nazumah-rad-172-167` and `/card/ntofo-strikes-rad-146-167` take anything price-shaped once Radiance ships; `/sets/radiance` stays primary for the set. Does NOT move radiance.ts's confirmed-Legend count — K'Sante is a sighting until Riot formally confirms him |
| `riftbound heartsteel`, `heartsteel riftbound cards`, `riftbound heartsteel kayn`, `ksante riftbound card` | `/blog/riftbound-heartsteel-cards` (added 2026-09-18, the day "LIVE MY LIFE" landed). **Nothing owned any music-skin-line intent** — a repo-wide search for HEARTSTEEL returned zero hits across articles, routes and card content. Deliberately named for the BAND, not the set, so it survives whichever product the cards actually land in | `/sets/radiance` and `/blog/riftbound-radiance-what-we-know` stay primary for the SET; this post targets the skin line and must not retitle onto "Radiance". `/guides/riftbound-variant-glossary` keeps `riftbound alt art`/`showcase`/`signature` — the post links down to it rather than re-explaining the tiers. If True Damage or K/DA cards get their own post later, the same band-not-set rule applies and this row gets siblings, **not** a rewrite into a generic "music cards" page |
| `riftbound heartsteel overnumbered`, `heartsteel overnumbered`, `radiance heartsteel cards`, `k'sante courageous`, `ksante courageous` | `/blog/riftbound-heartsteel-overnumbered-cards` (added 2026-09-26, the day Riot's official six-card graphic surfaced) — the **reveal** intent for the whole HEARTSTEEL sheet: RAD 178–183/167, which five are reprints (cross-checked against the OGN/SFD originals) and the one new card, K'Sante, Courageous. A SIBLING to the HEARTSTEEL post, not a rewrite: that post answers the music-video tease it was written for and now links here from a dated update | `/blog/riftbound-heartsteel-cards` keeps `riftbound heartsteel` and the band / skin-line intent; `/blog/riftbound-ksante-radiance-spoiler` keeps K'Sante's debut (`riftbound ksante`, `pride of nazumah`). Title omits "Radiance" + "spoiler" (the tracker owns that pair) and names the PRINTING, "Overnumbered", which is the part no other page answers. The six `/card/*-rad-17x/18x-167` pages keep their own `<card name> price` queries per this file's standing rule; when the official card list lands and the cards have prices, the card pages and `/sets/radiance` take over and this post is a candidate to fold into the HEARTSTEEL post |
| `radiance signature cards`, `riftbound signature cards`, `radiance signed cards`, `radiance signatures`, `heartsteel signature` | `/blog/riftbound-radiance-signature-cards` (added 2026-10-17, owner: "a blog post on all the signature cards in Radiance … highly SEO indexable") — all 16 Signatures, 168\* to 183\* plus 174a\*, who signed each, what each does and the 17 Oct first prices, with an ItemList | `/blog/riftbound-radiance-seraphine-signature` keeps Seraphine and the chase-card intent; the `/card/*-rad-1NNs-167` pages keep `<card name> price` |
| `riftbound metal cards`, `riftbound metal cards price`, `riftbound plated legends`, `riftbound prize wall`, `riftbound best of metal`, `riftbound medal cards` | `/blog/riftbound-metal-cards` (added 2026-10-25, owner: "the medal prize wall cards … a blog post on all the metal cards so far and the metal cards coming") — all 86 metal printings, how each is earned, TCGplayer prices, the 15 Oct prizing change | each metal card's own `/card/*-metal-prize-wall` / `*-metal-best-of` page keeps `<champion> metal card price` |
| `riftbound radiance promo cards`, `riftbound nexus night promos`, `riftbound summoner skirmish prizes`, `riftbound summoner skirmish playmat`, `riftbound lulu promo`, `riftbound ahri confident`, `riftbound pre rift radiance` | `/blog/riftbound-radiance-promo-cards` (added 2026-10-25) — Nexus Night Lulu 110a and runes, the 24-card pool, both Skirmishes with their Akali and Ahri playmats, Pre-Rift Heimerdinger | `/blog/riftbound-vendetta-nexus-night-promo-cards` keeps the Vendetta season |
| `riftbound radiance pull rates`, `riftbound ultimate rare`, `riftbound packed amphitheater`, `riftbound radiance worth it` | `/blog/riftbound-radiance-pull-rates` (added 2026-10-25) — Riot's pack layout, the 0.025% Ultimate Rare rate, odds per display | `/tools/box-ev` keeps `radiance box ev`; `/card/packed-amphitheater-rad-184-167` keeps `packed amphitheater price` |
| `riftbound legacy preorder`, `riftbound legacy booster box`, `riftbound legacy release date` | `/legacy-preorders` (added 2026-10-25) — every tracked store's Legacy pre-order, Riot's product list | `/release-dates` keeps the countdown; `/blog/riftbound-legacy-spoilers-set-6` keeps `legacy spoilers` and the card count |
| `riftbound legacy spoilers`, `legacy spoiler`, `set 6 spoilers`, `legacy card list` (until release) | `/blog/riftbound-legacy-spoilers-set-6` — opens with every revealed card, newest day first, then every card's text; its title carries the live count and new cards reach it minutes after they are committed (2026-12-22) | `/sets/legacy` carries the same gallery lower down and takes `legacy card list` over at release, 29 January 2027 |
| `riftbound legacy`, `riftbound legacy set` | `/sets/legacy` (indexable since 2026-11-01 with its hub, `LegacyHub`) — confirmed facts, the eight named Legends, products, live pre-order table, FAQ | `/legacy-preorders` keeps the pre-order and price queries; the spoilers post keeps `legacy spoilers` |
| `where to buy riftbound legacy`, `legacy preorder australia`, `legacy preorder uk` | `/blog/where-to-buy-riftbound-legacy` (added 2026-11-01) — which kinds of store have it, market by market, with dated 31 Oct prices | `/legacy-preorders` keeps the live prices; the post links it first |
| `legacy preorder sold out`, `riftbound legacy sold out` | `/blog/riftbound-legacy-preorders-selling-out` (added 2026-11-01) — the 31 Oct sell-out snapshot, the Reddit post's link | Never retitle onto "pre-order prices" (that is `/legacy-preorders`) |
| `riftbound legacy champion decks`, `legacy tryndamere deck`, `proving grounds 2nd edition`, `riftbound pg2` | `/blog/riftbound-legacy-champion-decks` (added 2026-11-01) — all eight 2027 precons in one post: Legacy's four Champion Decks and Proving Grounds 2nd Edition's four, contents, store prices, each champion's existing cards. One post, not two: two thin deck posts would have split the same buyer | `/champions/<slug>` keeps each champion's cards; `/sealed` keeps Origins' first-edition Proving Grounds |
| `riftbound legacy signature cards`, `legacy signatures`, `legacy overnumbered`, `riftbound legacy chase cards` | `/blog/riftbound-legacy-signature-cards` (added 2026-12-22) — every Legacy chase print shown so far, live from the reveal log, Legend by Legend, how many to expect, and what the 61 Signatures of the first five sets cost on 21 Dec | `/blog/riftbound-radiance-signature-cards` keeps `radiance signature cards` and the generic `riftbound signature cards`; `/blog/riftbound-legacy-spoilers-set-6` keeps `legacy spoilers`; `/card/*` keeps each card's price |
| `riftbound legacy legends`, `riftbound legacy legends leaked`, `legacy karma / vladimir / illaoi / heimerdinger legend` | `/guides/riftbound-legacy-legends` (added 2026-12-26) — all twelve slots: official cards, leaked photos labelled as leaks, the domain pattern, which product has which Legend | `/blog/riftbound-legacy-spoilers-set-6` keeps `legacy spoilers` and shows only cards shown in public by Riot or a partner; `/blog/riftbound-singed-legend-mad-chemist` keeps Singed |
| `riftbound legacy card gallery`, `riftbound legacy leaks`, `riftbound legacy cards`, `legacy card images` | `/sets/legacy/gallery` (own page since 2026-12-30) — every reveal and labelled leak in large pictures, live count in the title | `/blog/riftbound-legacy-spoilers-set-6` keeps `legacy spoilers` (day by day); `/guides/riftbound-legacy-legends` keeps the Legends and what each leak does |
| `riftbound legacy new mechanics`, `riftbound united keyword`, `legacy repeat` | `/blog/riftbound-legacy-mechanics-explained` (added 2026-12-22) — each mechanic on the cards shown so far, with what Riot has not answered | `/blog/riftbound-legacy-spoilers-set-6` keeps the card table; add a `/keywords/united` page only once Riot publishes the rule |
| `legacy booster box or vault bundle`, `which legacy product to pre-order` | `/blog/riftbound-legacy-booster-box-vs-vault-bundle` (added 2026-12-22) — box vs Vault vs Champion Deck, per pack, dated 22 Dec prices | `/legacy-preorders` keeps the live prices and `/blog/riftbound-legacy-champion-decks` the four decks |
| `riftbound k/da couture collection`, `kda couture collection price`, `riftbound worlds 2026 edition`, `riftbound worlds 2026 bundle`, `riftbound drawing` | `/blog/riftbound-kda-couture-collection-worlds-2026-edition` (added 2026-11-04) — both drawing-only boxes in one post: contents, Riot's prices, registration windows, how the drawing works; the homepage row (`RiotDrawingsRow`) links it | `/sealed/<slug>` of each product keeps the resale price once eBay rows exist; `/blog/riftbound-t1-worlds-champion-collection` keeps the T1 Player Bundle |
| `seraphine signature`, `riftbound 174*`, `radiance chase card` | `/blog/riftbound-radiance-seraphine-signature` (added 2026-10-17, owner: "the ultimate chase one … is the Seraphine one … make a blog post") — Seraphine 174\*/167 as the set's chase card, what the asterisk means, the 16 Oct chase prices and every Radiance Signature | `/blog/riftbound-radiance-chase-cards` keeps the price-history forecast; the `/card/*-rad-1NNs-167` pages keep `<card name> price` |
| `riftbound radiance chase cards`, `radiance chase cards`, `most expensive radiance card` | `/blog/riftbound-radiance-chase-cards` (refreshed 2026-11-20 from Search Console: 224 impressions at position 8.8 on a page that still said Radiance had no prices) — every chase tier's median on 18 Oct, 26 Oct, 12 Nov and 20 Nov, the ten dearest cards, then the 7 Oct pre-release map kept as written | `/blog/riftbound-radiance-signature-prices-now` keeps the Signature-by-Signature price intent; `/blog/riftbound-radiance-seraphine-signature` keeps Seraphine 174\* |
| `riftbound kda`, `riftbound k/da cards`, `kda riftbound`, `radiance kda`, `k/da special cards` | `/blog/riftbound-kda-cards` (added 2026-10-15, owner: a post each on Radiance's K/DA and HEARTSTEEL cards) — the five K/DA specials, RAD SP1–SP5/005, what each does, the members' other Radiance printings, and Vendetta's Crystal Rose prices as the like-for-like guide. A SIBLING to the HEARTSTEEL posts under the band-not-set rule above | `/sets/radiance` stays primary for the set; the five `/card/*-rad-sp*-005` pages keep `<card name> price`; `/guides/riftbound-vendetta-crystal-rose-cards` keeps Crystal Rose. HEARTSTEEL got NO third post: `/blog/riftbound-heartsteel-overnumbered-cards` was refreshed instead (15 Oct), since a third would split its intent |
| `kda couture collection`, `riftbound kda bundle`, `riftbound x k/da`, `kda drawing riftbound`, `k/da couture collection price` | `/blog/riftbound-kda-couture-collection` (added 2026-10-21, owner) — Riot's $150 K/DA bundle: contents, the 27–30 October drawing with local times, how the drawing works, and live prices for the four Legends and Packed Amphitheater it reprints | `/blog/riftbound-kda-cards` keeps the five SP specials; the card pages keep `<card name> price` |
| `riftbound colorless champion unit`, `radiance colorless champion`, `riftbound radiance new set mechanic`, `riftbound radiance teaser` | `/blog/riftbound-radiance-colorless-champion-unit` (added 2026-09-22, the day the redacted contents graphic circulated) — the **teaser-analysis** intent. The graphic created a query none of the seven existing Radiance pages answered, and this site can answer it better than anyone because it already holds the card that almost certainly IS the answer: Neeko, Blending In prints "Neutral", which is what `Colorless` means on `/domains/colorless` | Must NOT claim `radiance spoilers` (the tracker), `radiance card list` (`/sets/radiance`) or `radiance release date` (`/release-dates`) in its title — it links down to each instead. `/blog/riftbound-neeko-blending-in-spoiler` keeps `riftbound neeko`; this post argues about the teaser LINE, not the card, and defers to that post for the card itself |
| `riftbound radiance spoilers`, `radiance riftbound spoilers`, `riftbound radiance card reveals`, `radiance revealed cards` | `/blog/riftbound-radiance-spoilers` (added 2026-09-21, four days before Preview Season) — the **official-reveal** intent: a dated reveal log around a `setAll: "RAD"` gallery that fills itself as cards import, the same shape as `every-riftbound-vendetta-card-revealed`. Search Console 28d to 2026-09-21: "riftbound radiance spoilers" 1,152 impr / 163 clicks and "riftbound radiance card list" 817 / 49 were the site's #2 and #5 queries, and every click was landing on the mechanics-LEAK post because nothing owned the reveals | `/blog/riftbound-radiance-leaked-mechanics` keeps `riftbound radiance leaks` / `leak` (857 clicks/28d — do not retitle it toward "spoilers"). `/sets/radiance` keeps `radiance card list`; the tracker links down to it for the list and never claims "card list" in its title |
| `riftbound radiance preview season`, `radiance preview week 1`, `radiance legends revealed`, `ekko boy who shattered time`, `ziggs hexplosives expert`, `orianna lady of clockwork`, `radiance show off` | `/blog/riftbound-radiance-preview-week-one` (added 2026-09-29, from the first wave of finished Preview Season card images) — the **week-one analysis** intent: 23 cards read in full, the three Legends in print (Ekko, Ziggs, Orianna), Deploy / Show Off / Disarm confirmed on cards, and the first Signature numbers. A SIBLING to the tracker, not a second tracker: the tracker is the dated log and the self-filling gallery; this post reads one wave card by card | Title omits "spoiler" (the tracker is the only radiance+spoiler title). `/blog/riftbound-radiance-leaked-mechanics` keeps `radiance leak`; the three `/guides/riftbound-<mechanic>-explained` keep `riftbound deploy` / `showoff` / `disarm`; each `/card/*-rad-*` page keeps `<card name>` and `<card name> price` per this file's standing rule. If later waves get posts they are siblings named by week, never a rewrite of this one; after release `/sets/radiance` takes the set intent and these are fold candidates |
| `riftbound radiance`, `riftbound radiance cards`, `radiance card list` | `/sets/radiance` — the set hub. Generic template, so it fills in with real cards through Preview Season (25 Sep – 9 Oct 2026, opening at RQ Los Angeles) and gets live prices on release day with no new page. **Until release its title counts reveals against Riot's announced total** ("Riftbound Radiance Card List: N of 180 So Far", from `SETS[].announcedCards`) and its description dates the prices; the released-set "All N Cards + Prices" rung returns by itself on 23 Oct via `isPreorderSetCode()` (2026-09-25) | `/blog/riftbound-radiance-what-we-know` for the confirmed-facts write-up. Do **not** build `/guides/riftbound-radiance-card-list` until cards actually exist — a checklist guide with nothing to check is the thin page AdSense rejected the Vendetta cluster for |
| `riftbound radiance card gallery`, `radiance card gallery`, `riftbound radiance gallery`, `radiance card images` | **Superseded 2026-10-27: every `/sets/<set>/gallery` canonicalises to `/sets/<set>`, which now takes the gallery queries too ("One page per set in Google", DECISIONS.md).** Was: `/sets/radiance/gallery` — every Radiance printing shown so far on one page, with Riot's official card images (all 84 rows since 2026-09-30), filterable in the browser, no pagination. The generic `/sets/<set>/gallery` template with a **preview branch** (2026-09-30): until release its title counts what is shown ("Riftbound Radiance Card Gallery (84 So Far)"), its description dates the prices, and it carries a visible FAQ marked up as FAQPage plus text links to the set's Legends and domains. The released-set "All N Cards" rung returns by itself on 23 Oct via `isPreorderSetCode()` | `/sets/radiance` keeps `radiance card list` and `riftbound radiance cards`; the tracker keeps `spoilers` / `revealed`. The gallery's title never says "Card List", "Spoiler" or "Revealed" (`tests/set-gallery-preview.test.ts`), and it links to both. `/gallery` keeps the set-agnostic `riftbound card gallery` and lists Radiance apart as "Upcoming" so its partial count stays out of that title |
| `riftbound radiance release date`, `when does radiance come out`, `radiance countdown` | `/release-dates` — names no set in code, leads with whatever is next, and carries the countdown, the Event JSON-LD and an .ics | **Never rebuild a `/<set>-countdown` page.** It has been built and retired twice (`/vendetta-countdown`, `/radiance-countdown`, both now 301s); `lib/release-calendar.ts`'s header is the post-mortem |
| `riftbound radiance preorder`, `radiance booster box price`, `radiance vault` | `/radiance-preorders` — the only route on the site named for a set, deliberately: pre-order comparison is a real product with a real end date, and the page retires itself on 23 Oct 2026 via `isPreorderSetCode()`. Title "Riftbound Radiance Booster Box Pre-Order Prices" (47 characters, 2026-09-25): the booster-box phrase was in neither the old 72-character title nor the 204-character description. No price in it (the page renders in the visitor's currency) and no store count | Nothing. Do not write a "should you pre-order Radiance" post next to it — that intent is answered ON the page (the "When to pre-order" section), for exactly the cannibalisation reason this file exists |
| `where to buy riftbound radiance`, `radiance riftbound where to buy`, `riftbound radiance <country>`, `riot merch store radiance`, `radiance amazon` | `/blog/where-to-buy-riftbound-radiance` (added 2026-09-24) — the **which kind of seller, per market** intent: stores by country, Riot's Merch Store draw, marketplaces and big-box retailers, and what each product contains. Store prices in it are dated examples; it sends every price question to `/radiance-preorders` | `/radiance-preorders` keeps `radiance preorder` and every price phrase — the post's title says "Store Guide", never "pre-order price". `/guides/where-to-buy-riftbound-cards` keeps the set-agnostic `where to buy riftbound`; the post links up to it. Retire or fold into the umbrella guide after release, when Radiance is just another set in `/sealed` |
| `riftbound radiance epic cards`, `radiance epics`, `radiance epic prices` | `/guides/riftbound-radiance-epic-cards` (added 2026-10-23, release day, SEO sprint) — all 28 Epics in a dated release-day price table (cheapest in-stock US listing, stores in stock) plus a live gallery | `/sets/radiance` keeps `radiance card list`; `/cards/rarity/epic` keeps the set-agnostic `riftbound epic cards`; each `/card/*-rad-*` keeps `<card name> price` |
| `riftbound radiance alt art cards`, `radiance alt arts`, `radiance alternate art` | `/guides/riftbound-radiance-alt-art-cards` (added 2026-10-23) — the 19 "a" printings beside their base cards, release-day prices | `/guides/riftbound-variant-glossary` keeps the set-agnostic `riftbound alt art`; `/cards/printing/alternate-art` keeps the all-sets list; the signed Seraphine stays with `/blog/riftbound-radiance-seraphine-signature` |
| `riftbound radiance legends price`, `radiance legends list`, `cheapest radiance legend` | `/guides/riftbound-radiance-legends` (added 2026-10-23) — the nine Legends in all three printings (base Rare, overnumber, signed), release-day prices | `/blog/riftbound-radiance-preview-week-one` keeps `radiance legends revealed` (the reveal intent); `/blog/riftbound-radiance-signature-cards` keeps the signed prints; `/champions/<slug>` keeps `<champion> riftbound` |
| `riftbound secret garden`, `secret garden bundle`, `riftbound secret garden price`, `riftbound gift box` | `/blog/riftbound-secret-garden-bundle` (added 2026-09-12) — the event-exclusive US$70 gift box: contents, the nine 2026 events, and the regional price analysis. **No retail channel exists**, so `/sealed` can never own this query with a shop price the way it does for boosters | `/blog/riftbound-t1-worlds-champion-collection` — the other non-retail collector product, deliberately a different angle (serialised/signed vs alternate art) and cross-linked, so the two don't compete on "limited riftbound box" |
| `riftbound sets in order`, `riftbound set list`, `how many riftbound sets`, `riftbound set release dates` | `/guides/riftbound-sets-in-order` (added 2026-08-13, rewritten 2026-12-22) | Lists every set with its date and size, Legacy and The Reckoning included; `tests/set-sizes.test.ts` holds the table to `lib/release-calendar.ts`, so the two cannot drift. What is in the 2027 sets stays with the roadmap post |
| `riftbound origins card list`, `what's in the origins set`, `origins riftbound cards` | `/guides/whats-in-the-riftbound-origins-set` (added 2026-08-13) | Real rarity/domain/type breakdown computed from the catalogue, not estimated. Secondary: `/sets/origins` for the live browsable list |
| `riftbound card condition`, `nm lp mp hp riftbound`, `riftbound card grading` | `/guides/riftbound-card-condition-guide` (added 2026-08-13) | Distinct from `/guides/how-to-store-and-protect-riftbound-cards` (storage, not grading) — cross-linked both ways |
| `riftbound rarities` | **Decision needed** — either a new `/guides/riftbound-rarities-explained` hub, or fold into a beefed-up `/cards` intro. See backlog item 9. Existing `/cards/rarity/<rarity>` facet pages own the per-rarity queries either way. | `/cards/rarity/<rarity>` (per-rarity facet pages, already exist for Common/Uncommon/Rare/Epic/Showcase) |

## Rules intent

| Query pattern | Primary URL | Secondary |
|---|---|---|
| `riftbound rules` | `/guides/riftbound-rules-explained` (**not yet built — pure linking hub, backlog item 8**) | Links to Pre-Rift, sealed, banlist, empower/flow/burn |
| `riftbound prerift rules` | `/guides/riftbound-pre-rift-rules-explained` (exists) | — |
| `riftbound sealed rules` | `/guides/riftbound-sealed-rules-explained` (**not yet built — needs a verified rules source, backlog item 7**) | — |
| `riftbound banlist` / `riftbound ban list` | `/guides/riftbound-banlist-explained` (exists — prose + hand-curated slug list, NOT a DB-queryable ban flag; see backlog for why "is X banned" can't be a per-card FAQ) | `/blog/riftbound-july-2026-ban-list-update` (news angle on the same facts — keep distinct: guide = reference, blog = the update announcement) |

## Regional buying intent

| Query pattern | Primary URL | Notes |
|---|---|---|
| `buy riftbound cards australia` | `/blog/buy-riftbound-cards-australia` | Real: 19 AU stores tracked |
| `buy riftbound cards us` | `/blog/buy-riftbound-cards-us` | Real: ~19 US stores + TCGplayer + eBay |
| `buy riftbound cards uk` | `/blog/buy-riftbound-cards-uk` | Real: 14 UK stores + eBay |
| `riftbound singapore` | `/blog/riftbound-price-comparison-singapore` | Real: 11 SG stores |
| `buy riftbound cards canada` | `/blog/buy-riftbound-cards-canada` | Real: Canada landed as a full sixth market mid-pass (20 CA stores, CAD pricing, end-to-end) — this guide was rewritten to match the AU/NZ/US/UK/SG template with real data, replacing an earlier "honest interim" draft written before CA support existed. |
| `riftbound singapore/brunei/malaysia` | Existing SG post covers SG. Brunei/Malaysia — **not built**, same zero-infrastructure blocker as Canada (backlog item 6). | |
| `where to buy riftbound` (no market named) | `/guides/where-to-buy-riftbound-cards` (multi-market umbrella, exists) | Every regional post links back to this |
| `buy riftbound cards`, `buy riftbound cards online` (no market named) | `/` — the homepage. **Since 2026-09-24 the lead line of the hero subhead** ("Buy Riftbound cards at the best price", verbatim); the H1 went back to the head term `Riftbound Card Prices` (+ ` in <place>` on the region pages) by the growth-pass brief, and every market homepage now carries a server-rendered "Riftbound card prices today" table. From 2026-09-17 to 09-24 it was the H1: "Buy Riftbound cards at the best price". Nothing owned the bare, market-free transactional phrase before; the six rows above all require a market, and the umbrella guide answers the *research* half ("which stores exist"), not "take me to the cheapest one now" | **The homepage `<title>` deliberately does NOT carry this phrase** — it keeps `Riftbound Card Prices` (three audits, see below). That split is what stops root colliding with `/guides/where-to-buy-riftbound-cards`, whose own title leads "Where to Buy Riftbound Cards…", in the field that carries the most weight. Do not "reinforce" the H1 by putting the phrase in the title too. The four region home pages take the same H1 with ` in <place>` appended, which is the geo variant the six regional blog posts already own — so those posts stay primary for `buy riftbound cards <market>` on title strength |

## Events / competitive intent

| Query pattern | Primary URL | Notes |
|---|---|---|
| `riftbound events`, `riftbound event locator`, `riftbound regionals` | **Not built** — `/events` hub is backlog item 13, blocked on a real data source (no `Event` model, no dataset beyond one blog post). Needs your decision. | `/blog/riftbound-2026-regional-qualifier-los-angeles` (the one real event post that exists today) |
| `gen con`, worlds-adjacent queries | No dedicated page — would live under `/events` once built | — |

## Comparison / community intent

| Query pattern | Primary URL | Notes |
|---|---|---|
| `riftbound vs [competitor]`, price-tool comparisons | `/learn/riftbound-price-tracking-tools-compared` (**not built** — needs real competitor research first, backlog item 15) | — |
| `riftbound online`, `riftbound simulator`, `tcgarena` | `/learn/riftbound-online-and-simulators` (**not built**, backlog item 16) | — |
| `riftbound reddit`, `riftbound discord`, `riftbound gallery` | `/learn/riftbound-community-hubs` (**not built**, backlog item 16) | — |
| `uvs riftbound`, `lorcana`, `mtg commander` (comparison) | `/learn/riftbound-vs-universus-lorcana-mtg` (**not built**, backlog item 16) | — |

## Accessories intent

| Query pattern | Primary URL | Secondary (different angle) |
|---|---|---|
| `riftbound card size`, `what size are riftbound cards`, `riftbound card sleeve size`, `what size sleeves for riftbound` | `/guides/riftbound-card-size-sleeves-deck-boxes` (added 2026-09-12 — closes backlog item 14's sleeves/deck-box half) | — |
| `best sleeves for riftbound`, `riftbound deck box`, `riftbound storage box`, `riftbound binder` | `/guides/riftbound-card-size-sleeves-deck-boxes` — the accessory hub: sizing, the 65-sleeve deck arithmetic from the tracked tournament lists, deck-box capacity, binder page maths | `/guides/gradient-sleeves-for-riftbound-cards` keeps the narrower **aesthetic** query (`gradient sleeves riftbound`) and is linked as the colour-selection step; `/guides/how-to-store-and-protect-riftbound-cards` (450 words, long-term storage + humidity) links UP to the hub rather than competing |
| `riftbound playmat`, `riftbound playmat size` | `/guides/riftbound-card-size-sleeves-deck-boxes` (playmat section) — deliberately NOT a separate `/guides/riftbound-playmats` page as backlog item 14 originally scoped: the whole answer is "standard size, buy what you like", which is a section, not a page | — |

## Cross-market / import intent

| Query pattern | Primary URL | Secondary (different angle) |
|---|---|---|
| `are riftbound cards cheaper in <country>`, `cheapest country to buy riftbound cards`, `import riftbound cards`, `riftbound cards uk vs us price` | `/blog/are-riftbound-cards-cheaper-in-another-country` (added 2026-09-12) — the **should I leave my market** decision: delivered cost, de minimis thresholds, FX spread, and when importing genuinely pays | `/guides/where-to-buy-riftbound-cards` answers the different question **which stores in MY market** (4,800 words, six per-market sections) and stays primary for `where to buy riftbound`. The two link to each other explicitly; neither targets the other's phrase in its title or H1 |
| `buy riftbound cards <market>` | unchanged — the six per-market posts in the Regional buying intent table above | The import post links out to all six rather than restating any of them |

## Collection valuation intent

| Query pattern | Primary URL | Secondary (different angle) |
|---|---|---|
| `how much is my riftbound collection worth`, `riftbound collection value`, `value my riftbound cards`, `riftbound collection appraisal` | `/blog`-adjacent guide `/guides/how-much-is-your-riftbound-collection-worth` (added 2026-09-12). **Nothing owned this intent before** — a repo-wide search for "collection worth" returned zero hits across articles and routes, despite `/portfolio` and the Bulk Pricer both existing to answer it | `/deck` (the list pricer, which absorbed `/bulk-pricer` on 2026-09-25) and `/portfolio` are the TOOLS the guide sends you to — tool intent, not question intent, so no cannibalisation. `/guides/most-valuable-riftbound-cards` stays primary for `most valuable riftbound cards` (which cards), a different question from `what is mine worth` (how much) |
| `how to sell riftbound cards` | unchanged — `/blog/how-to-sell-riftbound-cards` | The valuation guide stops at the number and hands off to the selling post for the channels |

## Price-check intent

| Query pattern | Primary URL | Secondary (different angle) |
|---|---|---|
| `riftbound price comparison`, `compare riftbound card prices`, `riftbound price comparison site`, `cheapest riftbound cards` | `/` and the five region homepages — added 2026-09-27. Nothing owned the COMPARISON phrasing. The six meta DESCRIPTIONS now lead with "Compare Riftbound card prices…" (`lib/seo.ts` `homeDescription` / `regionHomeDescription`). The homepage share preview says "Riftbound price comparison engine", and so do the site JSON-LD (WebSite/Organization descriptions, a `WebApplication` node at `/#app`), a "What is RiftCompare?" FAQ and `/llms.txt`. **The `<title>` is deliberately NOT retitled onto this phrase**: it keeps the "Riftbound Card Prices" head term three audits settled (`tests/keyword-ownership.test.ts`) | `/singles` ("Buy Riftbound Singles — Compare Prices") keeps the singles angle; `/tools/best-basket` owns "cheapest delivered" for a LIST; `/browse` keeps `riftbound card list` |
| `riftbound trade calculator`, `riftbound trade value`, `is my riftbound trade fair` | `/trade` — retitled 2026-09-27 to "Riftbound Trade Calculator: Fair Trade Values". The old title was 68 characters with the suffix, so Google cut it mid-phrase. H1 "Riftbound Trade Calculator", own `WebApplication` JSON-LD | `/games/*` value-guessing games are games, not the calculator |
| `riftbound price check`, `price check riftbound card`, `check riftbound card price` | `/` — the homepage. Its description, hero subhead and a dedicated FAQ (real `FAQPage` JSON-LD) carry the phrase as of 2026-09-17; the search box IS the price check | `/browse` owns the list/database half of this and must not retitle onto "price check". The **many cards at once** query (`bulk price checker`) belongs to `/deck`'s list pricer since 2026-09-25, when the Premium-gated `/bulk-pricer` folded into it and started 301ing there — a genuinely different job, and free like this one |
| `riftbound price check` — **what it must NOT resolve to** | — | `/games/price-check` was a guess-the-price MINI-GAME (retired 2026-10-16; the URL 301s to `/games`). Until 2026-09-17 it was the only page on the site whose `<title>` contained the phrase, i.e. the site's de facto answer to a query about what a card is worth. Retitled "Price Check Game — …" to break the adjacency. **Do not put the bare phrase back in a game title.** |

Note this is a deliberate, scoped exception to the section immediately below:
`price check` is a distinct job-to-be-done phrase ("what is this worth right
now"), not one of the `<product> <price-word>` modifier long-tails that section
retired. The exception is one page and one phrase — it is not licence to
re-target `riftbound singles`/`riftbound cardmarket` etc.

| `riftbound <set> price guide`, `<set> price guide`, `riftbound <set> price list` | `/sets/<slug>` — the set hub, whose top title rung became `Riftbound <Set> Card List & Price Guide` on 2026-09-24, then (same day, growth pass) `Riftbound <Set> Card List & Price Guide (All <N> Cards)` with N the live card count, plus a server-rendered `#price-guide` table of every card, dearest first. Search Console 28d to 2026-09-19: 21 "price guide"/"price list" queries, **789 impressions and one click**, most of them set-scoped and sitting at positions 5.5–10. The phrase appeared in no title, description or heading anywhere in the app, so this is the ban-list failure again — page one for words the title does not contain | `Card List` still LEADS the title: it is the bigger query (`riftbound unleashed card list` alone is 885 impressions) and `tests/seo-landing-pages.test.ts` pins list-intent first. "Price Guide" replaced the weaker "Prices" only where it fits 60 chars — Spirit Forged and Origins: Proving Grounds fall to a shorter rung and carry the phrase in their description instead. The homepage title has carried the rung "Live Price Guide" since 2026-09-24 and keeps it for now (owner, 2026-10-02): it still LEADS with the `riftbound card prices` head term, settled across three audits, and the unscoped `riftbound price guide` / `riftbound price list` now belong to `/price-guide` (next row) — revisit dropping the homepage rung once Search Console shows `/price-guide` indexed. The bare `riftbound price list` moved to that row on 2026-10-02 |
| `riftbound price guide`, `riftbound card price guide`, `riftbound price list`, `riftbound card price list`, `all riftbound card prices` (no set named) | `/price-guide` — every card in one server-rendered, sortable, filterable price table (force-dynamic over one cached catalogue, 100 rows/page); title leads "Riftbound Price Guide", H1 the same; filtered/sorted/market views noindex + canonical to the clean URL | `/sets/<slug>` keeps every SET-scoped `<set> price guide`/`<set> price list`; `/` keeps `riftbound card prices`; `/browse` `riftbound card list`; `/cards/all` `every riftbound card`; `/blog/riftbound-card-values` keeps `riftbound card values` and links here; `/guides/most-valuable-riftbound-cards` / `/blog/most-expensive-riftbound-cards` keep the ranking queries — the dearest-first default sort never retitles onto them |

## Price-modifier long-tails — deliberately NOT primary-targeted

Per the trend data's own finding: `riftbound singles`, `riftbound card prices`,
`riftbound cardmarket` etc. have near-zero search volume. These are NOT owner
queries for any page — they're served as secondary/incidental phrasing inside
card, champion, set and regional pages (which target the real-volume queries:
card names, champion names, mechanics, set names) via the price-comparison
modules embedded in those pages, never as a page's primary keyword target.

**Partially superseded for `riftbound card prices` specifically**: the homepage
`<title>` has targeted that exact phrase since 2026-09-10, on live SERP evidence
(the page sat at #10 and was the only page-one result whose title lacked the
words — see `src/app/page.tsx`'s own comment). The near-zero-volume finding
above still stands for the rest of the list; this row is kept because the
*policy* (don't spray price modifiers across pages) is still right even where
one specific head term earned an exception.

**Market marker dropped 2026-09-17**: that title read
`Riftbound Card Prices (US) — Compare Every Store | RiftCompare` between
2026-08-30 and 2026-09-17 and now reads `Riftbound Card Prices — Compare Every
Store | RiftCompare`. Owner call ("it doesn't need to say US on the Chrome tab
header"). The head term is untouched — only the geo marker went, and the geo
signal it stood in for now rides hreflang (root is the x-default/en-US member of
the region-home set) plus the per-page H1s: root's names no market, each region
home's names its own. The failure `(US)` was added to fix — `/au` outranking
root for `riftbound card prices US` — is a measurable trigger to put it back if
Search Console shows it recurring.

**Checked 2026-09-24 against the real export (28 days to 2026-09-19): it has
not recurred.** `riftbound card prices US` does not appear in the query set at
all, and geo-qualified commercial queries as a whole total three queries and
eleven impressions. The marker stays off. Re-run the check the same way — filter
the Queries export for a country word beside a price/buy word — before anyone
argues for putting it back.

## Vendetta-cluster cannibalization audit (backlog item 25)

20 articles reference Vendetta in slug/title/tags (14 blog + 6 guide). Real
overlap clusters found, with a recommendation per cluster — **but the actual
301/consolidation is not executed in this pass**, because picking the URL to
keep requires real Search Console performance data this sandbox doesn't have
access to. Share that data and the redirects below can be wired same-day.

### Cluster A — "what's in the Vendetta set" (4 pages, real overlap)
- `/blog/riftbound-vendetta-everything-you-need-to-know` — evergreen master overview
- `/blog/every-riftbound-vendetta-card-revealed` — embedded live gallery (all 166 cards)
- `/blog/riftbound-vendetta-spoiler-season-complete-166-cards` — milestone/news angle ("spoiler season wrapped")
- `/guides/riftbound-vendetta-card-list` — text/checklist companion to the gallery

**Recommendation**: keep the gallery (`every-riftbound-vendetta-card-revealed`,
category blog) as the primary "what's in Vendetta" answer once real DB galleries
render — it's the highest-utility page (live, embedded, filterable). Fold
"everything you need to know" and "spoiler season complete" into it as sections
or 301 the weaker one of the two, and keep `riftbound-vendetta-card-list`
(guide) distinct only if it targets "card list" specifically as a text-search
term separate from "gallery"/"revealed" phrasing — otherwise merge it too.
**Needs your call on which URL has the real traffic before executing.**

### Cluster B — same-day early-release overlap (2 pages, published same day)
- `/blog/riftbound-vendetta-is-here-early-release` (2026-07-24)
- `/blog/how-to-start-buying-riftbound-vendetta-decks` (2026-07-24)

**Recommendation**: these have different enough angles (news: "it's trading
early" vs. actionable: "how to buy into the 3 archetypes") to coexist — lower
priority than Cluster A. Cross-link them explicitly if not already done rather
than consolidating.

### Cluster C — mechanic coverage overlap (not literally "vendetta" in slug, flagged anyway)
- `/blog/riftbound-vendetta-new-mechanics-flow-burn-empower` (all 3 mechanics, one post)
- `/guides/riftbound-empower-explained`, `/guides/riftbound-flow-explained`, `/guides/riftbound-burn-explained` (per-mechanic deep dives)
- `/keywords/empower`, `/keywords/flow`, `/keywords/burn` (reference pages — already de-cannibalized from the guides in a prior pass, see Task 4 history)

**Recommendation**: no action — the combined blog post serves "all 3 mechanics
at once" intent (a real, distinct query shape from "riftbound empower
explained"), and it already links out to each per-mechanic guide. Not a
cannibalization problem.

## Pokémon sealed intent (added 2026-10-01, the Pokémon section beta)

The section is off until the owner switches it on (docs/pokemon/README.md); these rows apply from then.

| Query pattern | Primary URL | Secondary (different angle) |
|---|---|---|
| `pokemon sealed prices` | `/pokemon` (title "Pokémon Sealed Prices: Booster Boxes, ETBs & Bundles") | `/pokemon/sealed` is the full grid; it is titled "All Pokémon Sealed Products" so the two never share a phrase |
| `pokemon booster box prices`, `pokemon etb price`, `pokemon booster bundle price` | the kind hubs `/pokemon/booster-boxes`, `/pokemon/elite-trainer-boxes`, `/pokemon/booster-bundles` | `/pokemon` links each; it no longer chases the kind terms itself |
| `price per pack pokemon`, `cheapest pokemon booster packs` | `/pokemon/price-per-pack` | each kind hub states its own lowest per-pack figure and links here |
| `<set> sealed`, `<set> sealed prices` (e.g. `phantasmal flames sealed`) | `/pokemon/sets/<set>` — "<Set> Sealed Prices & Price per Pack", its text written from the set's own data | — |
| `<set> booster box price`, `<set> etb price` | `/pokemon/sets/<set>` until product pages are indexed; then `/pokemon/sealed/<slug>` ("<Product> Price") takes it | Product pages are **noindex** until `POKEMON_INDEX_PRODUCTS=1`, and then only the stage-1 gate (`lib/pokemon/index-gate.ts`) |
| `pokemon tcg sets list`, `pokemon expansions` | `/pokemon/sets` | — |
| `booster box vs etb`, `pokemon center etb vs etb`, `how pokemon sealed prices are calculated` | the three `/pokemon/blog/<slug>` posts, once published (drafts 404 in production) | the kind hubs answer the price half of each query |
| `pokemon collector to riftbound` | unchanged — `/guides/pokemon-collector-to-riftbound` (a Riftbound switching guide, not a Pokémon price page) | No Pokémon page targets "riftbound" |

## Radiance price intent (added 2026-11-12, Search Console 28 days)

Price searches were answered by `/` and `/browse` (split queries "riftbound card prices", "riftbound price guide") and by a 17 October table. Two posts now own them; neither restates facts the set hub or an earlier post owns.

| Query pattern | Primary URL | Secondary (different angle) |
|---|---|---|
| `kda riftbound price`, `blade of the exile riftbound`, `radiance booster box price` | `/blog/riftbound-radiance-price-guide` (rarity medians, dearest playables, K/DA specials, sealed by market, all computed) | `/sets/radiance` is the card list and gallery; `/blog/where-to-buy-riftbound-radiance` keeps "where", `/radiance-preorders` keeps the pre-order list |
| `radiance price guide`, `riftbound radiance price guide`, `riftbound radiance card prices`, `radiance card list price`, `riftbound radiance price list` (moved 2026-11-27) | `/sets/radiance`: Google chose the set hub (3,583 impressions in 28 days to 23 Nov, the post 196), so the set title leads `Riftbound <Set> Card List & Price Guide (All <N> Cards)` again (DECISIONS.md 2026-11-27) | `/blog/riftbound-radiance-price-guide` keeps the rarity medians and K/DA angle |
| `radiance signature price(s)`, `riftbound signature card prices`, `radiance overnumbered price` | `/blog/riftbound-radiance-signature-prices-now` (16 Signatures + 17 overnumbered, three dates) | `/blog/riftbound-radiance-signature-cards` keeps "what is it / how many / who signed", with a 12 November price table at the top and the 17 October snapshot kept for the record |

## How to use this file going forward

1. Before writing new content, search this file for the target query.
2. If a row exists and you're not the listed Primary, don't build competing
   content for that query — build the Secondary angle instead, or extend the
   Primary page.
3. If no row exists, add one before publishing, and note the Primary/Secondary
   split explicitly in the new content's front matter or a comment.
4. When in doubt about "which page should rank", the deciding question is
   **whose visible H1/title/meta-description already targets that phrase** —
   if two pages both do, that's the cannibalization signal to fix, not ship a
   third page next to them.
5. **For a new SET specifically, publish fewer pages than feels natural.** Of
   ~24 Vendetta pre-release articles, 13 were 301'd away within eight weeks —
   first as a batch (`7997e00`, consolidating seven posts that restated the same
   launch facts in different words, written up as the cause of an AdSense
   low-value-content rejection), then on Search Console evidence (`4aab61f`:
   two of the flagship posts had 4 and 19 impressions in 28 days). The ones that
   survived all have **live data in them** — an embedded gallery, real decklists,
   `ebayPicks` — rather than a restatement of an announcement. A set's
   announcement facts belong on ONE page; everything else should be something
   only this site can compute.
