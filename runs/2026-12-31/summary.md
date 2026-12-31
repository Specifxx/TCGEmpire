# AEO audit 2026-12-31

_Reader fixed 28 Dec 2026: text in a `<header>` inside `<main>` is now read. Scores from before the fix do not compare for TCG Prices, SWU, FaB, YGO, Lorcana, Cyberpunk, Gundam and CamCompare: that jump is the measurement, not the sites. Same day, old reader to new: TCG Prices 65 to 74, Gundam 77 to 86, CamCompare 80 to 89; GEO TCG Prices 75 to 85, SWU 75 to 85, FaB 75 to 85, Cyberpunk 71 to 81, Gundam 61 to 71, CamCompare 53 to 63._

| Site | AEO score | Sitemap URLs | llms.txt | Schema types (sample) | Findings |
|---|---|---|---|---|---|
| riftcompare.com | 83 | 2598 | 200 | Organization, Person, Country, ContactPoint, WebSite, SearchAction, EntryPoint, ItemList | robots blocks sampled pages for meta-externalagent (3)<br>7 pages show an answer date older than 3 days |
| dexcompare.io | 95 | 171 | 200 | FAQPage, Question, Answer, Organization, ContactPoint, WebSite, SearchAction, EntryPoint | 2 pages show an answer date older than 3 days<br>duplicate titles: DexCompare — Pokémon sealed prices & stock from 960 stores |
| mtgcompare.app | 88 | 3099 | 200 | BreadcrumbList, ListItem, Organization, ContactPoint, WebSite, SearchAction, EntryPoint, Product | 5 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>2 pages show an answer date older than 3 days |
| opcompare.app | 74 | 1242 | 200 | Organization, Country, ContactPoint, WebSite, SearchAction, EntryPoint, ItemList, ListItem | robots blocks sampled pages for meta-externalagent (3)<br>11 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>6 pages show an answer date older than 3 days |
| tcgprices.app | 68 | 355 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, Product | robots blocks sampled pages for meta-externalagent (2)<br>8 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>4 of 7 product pages lack a dated price sentence under the h1 |
| lorcanacompare.com | 84 | 226 | 200 | Organization, WebSite, SearchAction, ItemList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>5 of 19 pages carry no Product/ItemList/Article/FAQ schema<br>1 pages show an answer date older than 3 days<br>duplicate titles: Lorcana Booster Box Prices — 617 Stores | Lorcana Compare |
| gundamcompare.com | 87 | 1079 | 200 | Organization, WebSite, SearchAction, ItemList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>9 of 16 pages carry no Product/ItemList/Article/FAQ schema<br>duplicate titles: Gundam Booster Box Prices — 393 Stores | Gundam Compare |
| cyberpunkcompare.com | 84 | 55 | 200 | Organization, WebSite, SearchAction, ItemList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>8 of 18 pages carry no Product/ItemList/Article/FAQ schema<br>3 pages show an answer date older than 3 days<br>duplicate titles: Cyberpunk TCG Booster Box Prices | Cyberpunk Compare |
| ygocompare.com | 84 | 925 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, BreadcrumbList | home schema has no sameAs<br>6 of 20 pages carry no Product/ItemList/Article/FAQ schema<br>3 pages show an answer date older than 3 days<br>duplicate titles: Yu-Gi-Oh! Booster Box Prices — 613 Stores | YGO Compare |
| swucompare.com | 86 | 103 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, Product | 4 of 18 pages carry no Product/ItemList/Article/FAQ schema<br>2 pages show an answer date older than 3 days<br>duplicate titles: Star Wars Unlimited Booster Box Prices | SWUCompare |
| www.fabcompare.app | 86 | 165 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, Product | 4 of 18 pages carry no Product/ItemList/Article/FAQ schema<br>2 pages show an answer date older than 3 days<br>duplicate titles: Flesh and Blood Booster Box Prices — 282 Stores | FabCompare |
| wargamecompare.com | 89 | 2423 | 200 | FAQPage, Question, Answer, WebSite, Organization, BreadcrumbList, ListItem, Product | home schema has no sameAs<br>19 of 24 pages carry no Product/ItemList/Article/FAQ schema |
| brickcompare.app | 89 | 3051 | 200 | Organization, ContactPoint, WebSite, SearchAction, Product, Brand, AggregateOffer, FAQPage | home schema has no sameAs<br>18 of 24 pages carry no Product/ItemList/Article/FAQ schema |
| ripthebox.com | 88 | 20 | 200 | Organization, ContactPoint, WebSite, Article, FAQPage, Question, Answer | home schema has no sameAs<br>7 of 9 pages carry no Product/ItemList/Article/FAQ schema |
| tcgreleasedates.com | 85 | 105 | 200 | WebSite, Organization, BreadcrumbList, ListItem | home schema has no sameAs<br>24 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>11 pages show an answer date older than 3 days |
| compareempire.com | 89 | 572 | 200 | Organization, ContactPoint, WebSite, BreadcrumbList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>9 of 24 pages carry no Product/ItemList/Article/FAQ schema |
| kaeyoung.com | 0 | - | - |  | home returned 503 |
| scentcompare.app | 86 | 452 | 200 | Organization, WebSite, FAQPage, Question, Answer, Product, Brand, AggregateOffer | home schema has no sameAs<br>16 of 19 pages carry no Product/ItemList/Article/FAQ schema<br>1 pages show an answer date older than 3 days |
| www.camcompare.app | 89 | 2823 | 200 | Organization, WebSite, FAQPage, Question, Answer, BreadcrumbList, ListItem, ItemList | home schema has no sameAs<br>12 of 24 pages carry no Product/ItemList/Article/FAQ schema |

## GEO (worth citing once read)

| Site | GEO score | GEO findings |
|---|---|---|
| riftcompare.com | 90 | 6 of 6 product answer lines don't name the store ("$X at Store") |
| dexcompare.io | 90 | 3 of 3 product answer lines don't name the store ("$X at Store") |
| mtgcompare.app | 75 | 13 of 24 pages have no question heading or FAQ to quote<br>6 of 6 product answer lines don't name the store ("$X at Store") |
| opcompare.app | 65 | 13 of 24 pages have no question heading or FAQ to quote<br>2 of 6 product pages carry no fresh date (schema dateModified/priceValidUntil or a visible date within 3 days)<br>6 of 6 product answer lines don't name the store ("$X at Store") |
| tcgprices.app | 55 | 13 of 24 pages have no question heading or FAQ to quote<br>4 of 7 product pages have no FAQPage<br>4 of 7 product pages carry no fresh date (schema dateModified/priceValidUntil or a visible date within 3 days)<br>7 of 7 product answer lines don't name the store ("$X at Store") |
| lorcanacompare.com | 86 | 3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| gundamcompare.com | 61 | 9 of 16 pages have no question heading or FAQ to quote<br>3 of 3 product pages have no FAQPage<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| cyberpunkcompare.com | 71 | 9 of 18 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| ygocompare.com | 76 | 2 of 2 product pages have no FAQPage<br>2 of 2 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| swucompare.com | 75 | 9 of 18 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store") |
| www.fabcompare.app | 75 | 9 of 18 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store") |
| wargamecompare.com | 53 | 24 of 24 pages have no question heading or FAQ to quote<br>3 of 3 product pages have no FAQPage<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| brickcompare.app | 63 | 18 of 24 pages have no question heading or FAQ to quote<br>6 of 6 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| ripthebox.com | 65 | 4 of 9 pages have no question heading or FAQ to quote<br>home Organization has no logo + url<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| tcgreleasedates.com | 65 | 10 of 24 pages have no question heading or FAQ to quote<br>home Organization has no logo + url<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| compareempire.com | 78 | 10 of 10 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| kaeyoung.com | 0 | site down |
| scentcompare.app | 63 | 15 of 19 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| www.camcompare.app | 53 | 21 of 24 pages have no question heading or FAQ to quote<br>8 of 8 product pages have no FAQPage<br>8 of 8 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |

## Buy links an AI shopping agent would hand out (sampled pages)

| Site | Buy links agents see | Tagged | eBay | TCGplayer | Amazon | Untagged example |
|---|---|---|---|---|---|---|
| riftcompare.com | 59 | 100% | 27/27 | 32/32 | - |  |
| dexcompare.io | 256 | 55% | 67/67 | 72/186 | 3/3 | `https://tcgplayer-cdn.tcgplayer.com/product/735498_in_1000x1000.jpg` |
| mtgcompare.app | 168 | 100% | 74/74 | 92/92 | 2/2 |  |
| opcompare.app | 254 | 100% | 153/153 | 101/101 | - |  |
| tcgprices.app | 0 | - | - | - | - |  |
| lorcanacompare.com | 0 | - | - | - | - |  |
| gundamcompare.com | 0 | - | - | - | - |  |
| cyberpunkcompare.com | 0 | - | - | - | - |  |
| ygocompare.com | 0 | - | - | - | - |  |
| swucompare.com | 0 | - | - | - | - |  |
| www.fabcompare.app | 0 | - | - | - | - |  |
| wargamecompare.com | 58 | 100% | 55/55 | - | 3/3 |  |
| brickcompare.app | 67 | 100% | 55/55 | - | 12/12 |  |
| ripthebox.com | 48 | 100% | 6/6 | 42/42 | - |  |
| tcgreleasedates.com | 281 | 100% | 228/228 | 53/53 | - |  |
| compareempire.com | 62 | 100% | 46/46 | - | 16/16 |  |
| kaeyoung.com | 0 | - | - | - | - |  |
| scentcompare.app | 61 | 100% | 46/46 | - | 15/15 |  |
| www.camcompare.app | 90 | 100% | 89/89 | - | 1/1 |  |
