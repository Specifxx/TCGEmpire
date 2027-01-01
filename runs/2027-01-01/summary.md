# AEO audit 2027-01-01

_Reader fixed 28 Dec 2026: text in a `<header>` inside `<main>` is now read. Scores from before the fix do not compare for TCG Prices, SWU, FaB, YGO, Lorcana, Cyberpunk, Gundam and CamCompare: that jump is the measurement, not the sites. Same day, old reader to new: TCG Prices 65 to 74, Gundam 77 to 86, CamCompare 80 to 89; GEO TCG Prices 75 to 85, SWU 75 to 85, FaB 75 to 85, Cyberpunk 71 to 81, Gundam 61 to 71, CamCompare 53 to 63._

| Site | AEO score | Sitemap URLs | llms.txt | Schema types (sample) | Findings |
|---|---|---|---|---|---|
| riftcompare.com | 84 | 2282 | 200 | Organization, Person, Country, ContactPoint, WebSite, SearchAction, EntryPoint, ItemList | robots blocks sampled pages for meta-externalagent (3)<br>8 pages show an answer date older than 3 days |
| dexcompare.io | 95 | 173 | 200 | FAQPage, Question, Answer, Organization, ContactPoint, WebSite, SearchAction, EntryPoint | 2 pages show an answer date older than 3 days<br>duplicate titles: DexCompare — Pokémon sealed prices & stock from 960 stores |
| mtgcompare.app | 88 | 2676 | 200 | BreadcrumbList, ListItem, Organization, ContactPoint, WebSite, SearchAction, EntryPoint, Product | 5 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>2 pages show an answer date older than 3 days |
| opcompare.app | 68 | 282 | 200 | Organization, Country, ContactPoint, WebSite, SearchAction, EntryPoint, ItemList, ListItem | robots blocks sampled pages for meta-externalagent (3)<br>7 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>schema problems: Product without image<br>7 pages show an answer date older than 3 days |
| tcgprices.app | 65 | 396 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, Product | robots blocks sampled pages for meta-externalagent (2)<br>6 pages spell "noindex" in the <head> for another crawler: Brave (Claude's search) drops them; write googlebot "none"<br>8 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>4 of 7 product pages lack a dated price sentence under the h1 |
| lorcanacompare.com | 85 | 226 | 200 | Organization, WebSite, SearchAction, ItemList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>5 of 19 pages carry no Product/ItemList/Article/FAQ schema<br>1 pages show an answer date older than 3 days<br>duplicate titles: Lorcana Booster Box Prices — 617 Stores | Lorcana Compare |
| gundamcompare.com | 85 | 260 | 200 | Organization, WebSite, SearchAction, ItemList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>10 of 16 pages carry no Product/ItemList/Article/FAQ schema<br>2 pages show an answer date older than 3 days<br>duplicate titles: Gundam Booster Box Prices — 393 Stores | Gundam Compare |
| cyberpunkcompare.com | 85 | 55 | 200 | Organization, WebSite, SearchAction, ItemList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>8 of 18 pages carry no Product/ItemList/Article/FAQ schema<br>4 pages show an answer date older than 3 days<br>duplicate titles: Cyberpunk TCG Booster Box Prices | Cyberpunk Compare |
| ygocompare.com | 81 | 921 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, BreadcrumbList | home schema has no sameAs<br>20 pages spell "noindex" in the <head> for another crawler: Brave (Claude's search) drops them; write googlebot "none"<br>6 of 20 pages carry no Product/ItemList/Article/FAQ schema<br>4 pages show an answer date older than 3 days<br>duplicate titles: Yu-Gi-Oh! Booster Box Prices — 613 Stores | YGO Compare |
| swucompare.com | 86 | 103 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, Product | 4 of 18 pages carry no Product/ItemList/Article/FAQ schema<br>2 pages show an answer date older than 3 days<br>duplicate titles: Star Wars Unlimited Booster Box Prices | SWUCompare |
| www.fabcompare.app | 87 | 165 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, Product | 4 of 18 pages carry no Product/ItemList/Article/FAQ schema<br>2 pages show an answer date older than 3 days<br>duplicate titles: Flesh and Blood Booster Box Prices — 281 Stores | FabCompare |
| wargamecompare.com | 85 | 116 | 200 | FAQPage, Question, Answer, WebSite, Organization, BreadcrumbList, ListItem, Product | home schema has no sameAs<br>12 of 18 pages carry no Product/ItemList/Article/FAQ schema<br>1 pages show an answer date older than 3 days<br>duplicate titles: Warhammer Price Comparison: Discount Stores | WargameCompare |
| brickcompare.app | 82 | 651 | 200 | Organization, ContactPoint, WebSite, SearchAction, Product, Brand, AggregateOffer, FAQPage | home schema has no sameAs<br>13 of 21 pages carry no Product/ItemList/Article/FAQ schema<br>schema problems: Article without author |
| ripthebox.com | 88 | 21 | 200 | Organization, ContactPoint, WebSite, Article, FAQPage, Question, Answer | home schema has no sameAs<br>7 of 9 pages carry no Product/ItemList/Article/FAQ schema |
| tcgreleasedates.com | 85 | 109 | 200 | WebSite, Organization, BreadcrumbList, ListItem | home schema has no sameAs<br>24 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>11 pages show an answer date older than 3 days |
| compareempire.com | 89 | 578 | 200 | Organization, ContactPoint, WebSite, BreadcrumbList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>9 of 24 pages carry no Product/ItemList/Article/FAQ schema |
| kaeyoung.com | 0 | - | - |  | home returned 503 |
| scentcompare.app | 87 | 244 | 200 | Organization, WebSite, FAQPage, Question, Answer, Product, Brand, AggregateOffer | home schema has no sameAs<br>14 of 17 pages carry no Product/ItemList/Article/FAQ schema<br>1 pages show an answer date older than 3 days |
| www.camcompare.app | 87 | 723 | 200 | Organization, WebSite, FAQPage, Question, Answer, BreadcrumbList, ListItem, ItemList | home schema has no sameAs<br>17 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>2 pages show an answer date older than 3 days |

## GEO (worth citing once read)

| Site | GEO score | GEO findings |
|---|---|---|
| riftcompare.com | 90 | 6 of 6 product answer lines don't name the store ("$X at Store") |
| dexcompare.io | 90 | 3 of 3 product answer lines don't name the store ("$X at Store") |
| mtgcompare.app | 75 | 13 of 24 pages have no question heading or FAQ to quote<br>6 of 6 product answer lines don't name the store ("$X at Store") |
| opcompare.app | 80 | 2 of 6 product pages carry no fresh date (schema dateModified/priceValidUntil or a visible date within 3 days)<br>6 of 6 product answer lines don't name the store ("$X at Store") |
| tcgprices.app | 55 | 13 of 24 pages have no question heading or FAQ to quote<br>4 of 7 product pages have no FAQPage<br>4 of 7 product pages carry no fresh date (schema dateModified/priceValidUntil or a visible date within 3 days)<br>7 of 7 product answer lines don't name the store ("$X at Store") |
| lorcanacompare.com | 86 | 3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| gundamcompare.com | 61 | 9 of 16 pages have no question heading or FAQ to quote<br>2 of 2 product pages have no FAQPage<br>2 of 2 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| cyberpunkcompare.com | 71 | 9 of 18 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| ygocompare.com | 76 | 2 of 2 product pages have no FAQPage<br>2 of 2 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| swucompare.com | 75 | 9 of 18 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store") |
| www.fabcompare.app | 75 | 9 of 18 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store") |
| wargamecompare.com | 53 | 17 of 18 pages have no question heading or FAQ to quote<br>3 of 3 product pages have no FAQPage<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| brickcompare.app | 63 | 12 of 21 pages have no question heading or FAQ to quote<br>6 of 6 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| ripthebox.com | 65 | 4 of 9 pages have no question heading or FAQ to quote<br>home Organization has no logo + url<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| tcgreleasedates.com | 80 | home Organization has no logo + url<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| compareempire.com | 78 | 10 of 10 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| kaeyoung.com | 0 | site down |
| scentcompare.app | 63 | 13 of 17 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| www.camcompare.app | 53 | 21 of 24 pages have no question heading or FAQ to quote<br>3 of 3 product pages have no FAQPage<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |

## Buy links an AI shopping agent would hand out (sampled pages)

| Site | Buy links agents see | Tagged | eBay | TCGplayer | Amazon | Untagged example |
|---|---|---|---|---|---|---|
| riftcompare.com | 65 | 100% | 34/34 | 31/31 | - |  |
| dexcompare.io | 264 | 57% | 71/71 | 76/190 | 3/3 | `https://tcgplayer-cdn.tcgplayer.com/product/735498_in_1000x1000.jpg` |
| mtgcompare.app | 188 | 100% | 85/85 | 100/100 | 3/3 |  |
| opcompare.app | 239 | 100% | 148/148 | 91/91 | - |  |
| tcgprices.app | 0 | - | - | - | - |  |
| lorcanacompare.com | 0 | - | - | - | - |  |
| gundamcompare.com | 0 | - | - | - | - |  |
| cyberpunkcompare.com | 0 | - | - | - | - |  |
| ygocompare.com | 0 | - | - | - | - |  |
| swucompare.com | 0 | - | - | - | - |  |
| www.fabcompare.app | 0 | - | - | - | - |  |
| wargamecompare.com | 49 | 100% | 49/49 | - | - |  |
| brickcompare.app | 55 | 100% | 43/43 | - | 12/12 |  |
| ripthebox.com | 48 | 100% | 6/6 | 42/42 | - |  |
| tcgreleasedates.com | 311 | 100% | 252/252 | 59/59 | - |  |
| compareempire.com | 62 | 100% | 46/46 | - | 16/16 |  |
| kaeyoung.com | 0 | - | - | - | - |  |
| scentcompare.app | 65 | 100% | 50/50 | - | 15/15 |  |
| www.camcompare.app | 60 | 100% | 60/60 | - | - |  |

## Google's AI answers (AI Overviews and AI Mode), 2026-12-02 to 2026-12-29

| Site | Shown | Clicks | Click rate | 28 days before: shown | clicks |
|---|---|---|---|---|---|
| mtgcompare.app | 7745 | 204 | 2.6% | 2023 | 97 |
| riftcompare.com | 6923 | 157 | 2.3% | 12026 | 207 |
| dexcompare.io | 1210 | 22 | 1.8% | 535 | 19 |
| tcgreleasedates.com | 1128 | 18 | 1.6% | 0 | 0 |
| lorcanacompare.com | 309 | 8 | 2.6% | 509 | 23 |
| cyberpunkcompare.com | 268 | 5 | 1.9% | 250 | 8 |
| opcompare.app | 162 | 4 | 2.5% | 373 | 15 |
| brickcompare.app | 50 | 1 | 2.0% | 9 | 0 |
| wargamecompare.com | 35 | 5 | 14.3% | 86 | 12 |
| compareempire.com | 32 | 2 | 6.3% | 60 | 5 |
| scentcompare.app | 29 | 3 | 10.3% | 96 | 17 |
| swucompare.com | 12 | 2 | 16.7% | 0 | 0 |
| www.camcompare.app | 9 | 0 | 0.0% | 2431 | 16 |
| www.fabcompare.app | 6 | 0 | 0.0% | 0 | 0 |
| gundamcompare.com | 5 | 0 | 0.0% | 124 | 0 |
| figurecompare.com | 4 | 0 | 0.0% | 21 | 1 |
| tcgprices.app | 3 | 0 | 0.0% | 273 | 2 |
| ygocompare.com | 1 | 0 | 0.0% | 55 | 0 |
| ripthebox.com | 0 | 0 | - | 0 | 0 |

**mtgcompare.app**, most shown pages:
- /us/cheapest-packs: shown 769, 14 clicks (1.8%)
- /us/type/collector-booster-boxes: shown 337, 1 clicks (0.3%)
- /us: shown 279, 11 clicks (3.9%)
- /us/guides/best-mtg-booster-boxes-to-buy: shown 230, 1 clicks (0.4%)
- /au: shown 226, 9 clicks (4.0%)
- /ca/boxing-day: shown 209, 16 clicks (7.7%)
- /us/type/play-booster-boxes: shown 206, 3 clicks (1.5%)
- /: shown 183, 11 clicks (6.0%)
- /us/guides/mtg-booster-box-prices: shown 183, 1 clicks (0.5%)
- /us/guides/how-to-identify-rare-magic-cards: shown 158, 2 clicks (1.3%)
- /ca/cheapest-packs: shown 155, 6 clicks (3.9%)
- /ca: shown 143, 8 clicks (5.6%)

**riftcompare.com**, most shown pages:
- /: shown 542, 22 clicks (4.1%)
- /decks: shown 375, 8 clicks (2.1%)
- /guides/why-riftbound-card-prices-change: shown 277, 3 clicks (1.1%)
- /blog/riftbound-legacy-spoilers-set-6: shown 263, 4 clicks (1.5%)
- /guides/riftbound-card-size-sleeves-deck-boxes: shown 229, 1 clicks (0.4%)
- /blog/riftbound-metal-cards: shown 216, 4 clicks (1.9%)
- /games/pack-sim: shown 210, 14 clicks (6.7%)
- /sg: shown 206, 12 clicks (5.8%)
- /ca: shown 194, 3 clicks (1.5%)
- /au: shown 189, 10 clicks (5.3%)
- /guides/riftbound-showoff-explained: shown 172, 1 clicks (0.6%)
- /blog/are-riftbound-cards-a-real-investment: shown 162, 2 clicks (1.2%)

**dexcompare.io**, most shown pages:
- /: shown 282, 11 clicks (3.9%)
- /us/guides/pokemon-chaos-rising-vs-perfect-order: shown 172, 0 clicks (0.0%)
- /us/cheapest-packs: shown 82, 0 clicks (0.0%)
- /us/guides/pokemon-tcg-msrp: shown 77, 3 clicks (3.9%)
- /sg/sets/30th-celebration: shown 49, 1 clicks (2.0%)
- /au/guides/cheapest-pokemon-booster-box: shown 37, 0 clicks (0.0%)
- /ca/guides/pokemon-chaos-rising-vs-perfect-order: shown 34, 0 clicks (0.0%)
- /us/guides/cheapest-pokemon-booster-box: shown 29, 0 clicks (0.0%)
- /sg/cheapest-packs: shown 27, 0 clicks (0.0%)
- /us: shown 25, 0 clicks (0.0%)
- /sg: shown 24, 0 clicks (0.0%)
- /us/guides/cheapest-way-to-buy-pokemon-packs: shown 24, 0 clicks (0.0%)

**tcgreleasedates.com**, most shown pages:
- /one-piece/op18-the-dominance-of-god: shown 1105, 18 clicks (1.6%)
- /cookierun-braverse/starter-deck-11-timeline-of-fate: shown 2, 0 clicks (0.0%)
- /cyberpunk-tcg/welcome-to-night-city-retail: shown 2, 0 clicks (0.0%)
- /grand-archive/casella-re-collection-skys-cantatrice: shown 2, 0 clicks (0.0%)
- /pokemon/me06-delta-reign: shown 2, 0 clicks (0.0%)
- /star-wars-unlimited/icons-2027-edition: shown 2, 0 clicks (0.0%)
- /cardfight-vanguard/dz-bt16-parallactic-dawn: shown 1, 0 clicks (0.0%)
- /cardfight-vanguard/dz-tbp02-persona-30th-anniversary: shown 1, 0 clicks (0.0%)
- /cyberpunk-tcg/welcome-to-night-city-retail/welcome-to-night-city-retail-booster-box: shown 1, 0 clicks (0.0%)
- /dragon-ball-super-fusion-world/brightness-of-hope: shown 1, 0 clicks (0.0%)
- /dragon-ball-super-masters: shown 1, 0 clicks (0.0%)
- /final-fantasy-tcg/memories-of-life: shown 1, 0 clicks (0.0%)

**lorcanacompare.com**, most shown pages:
- /sealed/illumineers-trove: shown 41, 1 clicks (2.4%)
- /sealed/booster-box: shown 21, 0 clicks (0.0%)
- /: shown 19, 1 clicks (5.3%)
- /boxing-day: shown 17, 2 clicks (11.8%)
- /cards/rarity/enchanted: shown 16, 0 clicks (0.0%)
- /sealed/starter-deck: shown 16, 0 clicks (0.0%)
- /cards/rarity/legendary: shown 11, 1 clicks (9.1%)
- /stores: shown 11, 0 clicks (0.0%)
- /blog/azurite-sea-most-valuable-cards: shown 10, 1 clicks (10.0%)
- /blog/reign-of-jafar-most-valuable-cards: shown 10, 0 clicks (0.0%)
- /sealed/prerelease: shown 10, 0 clicks (0.0%)
- /sets: shown 9, 0 clicks (0.0%)

**cyberpunkcompare.com**, most shown pages:
- /blog/cyberpunk-tcg-beta-vs-retail-booster-box: shown 136, 2 clicks (1.5%)
- /blog/cyberpunk-tcg-gift-guide-what-to-buy: shown 24, 1 clicks (4.2%)
- /blog/cyberpunk-tcg-pre-release-kit-vs-starter-deck-vs-booster-box: shown 23, 0 clicks (0.0%)
- /boxing-day: shown 14, 0 clicks (0.0%)
- /: shown 12, 1 clicks (8.3%)
- /blog/how-many-packs-in-a-cyberpunk-tcg-booster-box: shown 12, 0 clicks (0.0%)
- /blog/cyberpunk-tcg-retail-booster-box-price-now: shown 11, 0 clicks (0.0%)
- /blog: shown 7, 0 clicks (0.0%)
- /sealed: shown 6, 0 clicks (0.0%)
- /blog/cyberpunk-tcg-beta-prices-before-retail-release: shown 4, 1 clicks (25.0%)
- /blog/cyberpunk-tcg-rarities-explained: shown 4, 0 clicks (0.0%)
- /blog/cyberpunk-tcg-starter-decks-the-heist-vs-embracing-power: shown 4, 0 clicks (0.0%)

**opcompare.app**, most shown pages:
- /: shown 162, 4 clicks (2.5%)

**brickcompare.app**, most shown pages:
- /au: shown 19, 0 clicks (0.0%)
- /uk: shown 8, 1 clicks (12.5%)
- /: shown 6, 0 clicks (0.0%)
- /ca/minifig/fig-018030: shown 2, 0 clicks (0.0%)
- /au/minifig/fig-002022: shown 1, 0 clicks (0.0%)
- /au/price/200-plus: shown 1, 0 clicks (0.0%)
- /au/set/10459-bluey-s-family-house: shown 1, 0 clicks (0.0%)
- /au/set/31216-keith-haring-dancing-figures: shown 1, 0 clicks (0.0%)
- /au/set/75455-boba-fett: shown 1, 0 clicks (0.0%)
- /ca/set/76352-avengers-doomsday-new-avengers-tower: shown 1, 0 clicks (0.0%)
- /set/77258-f1-academy-lego-race-car: shown 1, 0 clicks (0.0%)
- /themes/ninjago: shown 1, 0 clicks (0.0%)

**wargamecompare.com**, most shown pages:
- /: shown 19, 3 clicks (15.8%)
- /us: shown 4, 1 clicks (25.0%)
- /ca/boxing-day: shown 4, 0 clicks (0.0%)
- /au: shown 2, 0 clicks (0.0%)
- /is-this-a-good-price: shown 2, 0 clicks (0.0%)
- /us/boxing-day: shown 1, 1 clicks (100.0%)
- /about: shown 1, 0 clicks (0.0%)
- /au/boxing-day: shown 1, 0 clicks (0.0%)
- /au/guides: shown 1, 0 clicks (0.0%)
- /au/p/emperors-children-lord-kakophonist: shown 1, 0 clicks (0.0%)
- /au/stores/aussiehobbies: shown 1, 0 clicks (0.0%)
- /ca/p/warhammer-40-000-crusade-tyrannic-war: shown 1, 0 clicks (0.0%)

**compareempire.com**, most shown pages:
- /: shown 20, 2 clicks (10.0%)
- /brands/audio: shown 2, 0 clicks (0.0%)
- /laptops/hp-omnibook-3-14-inch-laptop-next-gen-ai-14-hz0007qu-silver: shown 2, 0 clicks (0.0%)
- /robot-vacuums/dyson-r2-nurovi-wash-plusdry-robot-vacuum-664872-01: shown 1, 0 clicks (0.0%)
- /uk/cpus/intel-core-i5-11400f: shown 1, 0 clicks (0.0%)
- /us/laptops/dell-pro-13-premium-laptop: shown 1, 0 clicks (0.0%)
- /laptops/hp-elitebook-6-g1i-16-inch-laptop-ai-pc-silver-c86nvpa: shown 1, 0 clicks (0.0%)
- /laptops/hp-omnibook-3-14-inch-laptop-next-gen-ai-14-hz0009qu-silver: shown 1, 0 clicks (0.0%)
- /laptops/hp-omnibook-7-16-inch-laptop-next-gen-ai-16-bh0037tu-silver: shown 1, 0 clicks (0.0%)
- /laptops/hp-omnibook-ultra-14-inch-laptop-next-gen-ai-14-kd0116tu-gray: shown 1, 0 clicks (0.0%)
- /phones/apple-iphone-17: shown 1, 0 clicks (0.0%)
- /phones/samsung-galaxy-a26: shown 1, 0 clicks (0.0%)

**scentcompare.app**, most shown pages:
- /: shown 23, 3 clicks (13.0%)
- /brands/jacomo: shown 7, 0 clicks (0.0%)
- /brands/aedes-de-venustas: shown 5, 0 clicks (0.0%)
- /notes/tomato-leaf: shown 5, 0 clicks (0.0%)
- /product/hugo-boss-fathers-day-2026-bottled-edp-100ml-giftset: shown 3, 0 clicks (0.0%)
- /product/oman-luxury-nasaj-100ml-in-manufacturers-bottle: shown 1, 0 clicks (0.0%)

**swucompare.com**, most shown pages:
- /: shown 5, 1 clicks (20.0%)
- /sets/icons-2027-edition: shown 2, 1 clicks (50.0%)
- /sets/homeworlds: shown 2, 0 clicks (0.0%)
- /blog/best-star-wars-unlimited-product-for-beginners: shown 1, 0 clicks (0.0%)
- /sealed/collection: shown 1, 0 clicks (0.0%)
- /tools: shown 1, 0 clicks (0.0%)

**www.camcompare.app**, most shown pages:
- /: shown 4, 0 clicks (0.0%)
- /world/fujifilm: shown 3, 0 clicks (0.0%)
- /au/accessories/microphones: shown 1, 0 clicks (0.0%)
- /compare/canon-eos-c400-vs-red-komodo-x: shown 1, 0 clicks (0.0%)

**www.fabcompare.app**, most shown pages:
- /sealed/booster-box: shown 3, 0 clicks (0.0%)
- /: shown 1, 0 clicks (0.0%)
- /card/silver-age-outbreak-deck-mortimer-living-virus: shown 1, 0 clicks (0.0%)
- /premium: shown 1, 0 clicks (0.0%)
- /preorders/mastery-pack-assassin: shown 1, 0 clicks (0.0%)

**gundamcompare.com**, most shown pages:
- /: shown 2, 0 clicks (0.0%)
- /blog/gundam-card-game-rarities-explained: shown 2, 0 clicks (0.0%)
- /blog/gundam-card-game-booster-box-worth-it: shown 1, 0 clicks (0.0%)

**figurecompare.com**, most shown pages:
- /: shown 4, 0 clicks (0.0%)

**tcgprices.app**, most shown pages:
- /list-your-store: shown 2, 0 clicks (0.0%)
- /games/riftbound/deck: shown 1, 0 clicks (0.0%)

**ygocompare.com**, most shown pages:
- /: shown 1, 0 clicks (0.0%)

