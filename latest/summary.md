# AEO audit 2027-01-01

_Reader fixed 28 Dec 2026: text in a `<header>` inside `<main>` is now read. Scores from before the fix do not compare for TCG Prices, SWU, FaB, YGO, Lorcana, Cyberpunk, Gundam and CamCompare: that jump is the measurement, not the sites. Same day, old reader to new: TCG Prices 65 to 74, Gundam 77 to 86, CamCompare 80 to 89; GEO TCG Prices 75 to 85, SWU 75 to 85, FaB 75 to 85, Cyberpunk 71 to 81, Gundam 61 to 71, CamCompare 53 to 63._

| Site | AEO score | Sitemap URLs | llms.txt | Schema types (sample) | Findings |
|---|---|---|---|---|---|
| riftcompare.com | 83 | 2282 | 200 | Organization, Person, Country, ContactPoint, WebSite, SearchAction, EntryPoint, ItemList | robots blocks sampled pages for meta-externalagent (3)<br>7 pages show an answer date older than 3 days |
| dexcompare.io | 95 | 173 | 200 | FAQPage, Question, Answer, Organization, ContactPoint, WebSite, SearchAction, EntryPoint | 2 pages show an answer date older than 3 days<br>duplicate titles: DexCompare — Pokémon sealed prices & stock from 960 stores |
| mtgcompare.app | 88 | 3666 | 200 | BreadcrumbList, ListItem, Organization, ContactPoint, WebSite, SearchAction, EntryPoint, Product | 5 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>2 pages show an answer date older than 3 days |
| opcompare.app | 74 | 1240 | 200 | Organization, Country, ContactPoint, WebSite, SearchAction, EntryPoint, ItemList, ListItem | robots blocks sampled pages for meta-externalagent (3)<br>11 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>6 pages show an answer date older than 3 days |
| tcgprices.app | 68 | 360 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, Product | robots blocks sampled pages for meta-externalagent (2)<br>8 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>4 of 7 product pages lack a dated price sentence under the h1 |
| lorcanacompare.com | 84 | 226 | 200 | Organization, WebSite, SearchAction, ItemList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>5 of 19 pages carry no Product/ItemList/Article/FAQ schema<br>1 pages show an answer date older than 3 days<br>duplicate titles: Lorcana Booster Box Prices — 617 Stores | Lorcana Compare |
| gundamcompare.com | 87 | 259 | 200 | Organization, WebSite, SearchAction, ItemList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>10 of 16 pages carry no Product/ItemList/Article/FAQ schema<br>duplicate titles: Gundam Booster Box Prices — 393 Stores | Gundam Compare |
| cyberpunkcompare.com | 84 | 58 | 200 | Organization, WebSite, SearchAction, ItemList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>7 of 19 pages carry no Product/ItemList/Article/FAQ schema<br>3 pages show an answer date older than 3 days<br>duplicate titles: Cyberpunk TCG Booster Box Prices | Cyberpunk Compare |
| ygocompare.com | 84 | 921 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, BreadcrumbList | home schema has no sameAs<br>6 of 20 pages carry no Product/ItemList/Article/FAQ schema<br>3 pages show an answer date older than 3 days<br>duplicate titles: Yu-Gi-Oh! Booster Box Prices — 613 Stores | YGO Compare |
| swucompare.com | 86 | 103 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, Product | 4 of 18 pages carry no Product/ItemList/Article/FAQ schema<br>2 pages show an answer date older than 3 days<br>duplicate titles: Star Wars Unlimited Booster Box Prices | SWUCompare |
| www.fabcompare.app | 86 | 165 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, Product | 4 of 18 pages carry no Product/ItemList/Article/FAQ schema<br>2 pages show an answer date older than 3 days<br>duplicate titles: Flesh and Blood Booster Box Prices — 282 Stores | FabCompare |
| wargamecompare.com | 84 | 116 | 200 | FAQPage, Question, Answer, WebSite, Organization, BreadcrumbList, ListItem, Product | home schema has no sameAs<br>12 of 18 pages carry no Product/ItemList/Article/FAQ schema<br>1 pages show an answer date older than 3 days<br>duplicate titles: Warhammer Price Comparison: Discount Stores | WargameCompare |
| brickcompare.app | 81 | 651 | 200 | Organization, ContactPoint, WebSite, SearchAction, Product, Brand, AggregateOffer, FAQPage | home schema has no sameAs<br>13 of 21 pages carry no Product/ItemList/Article/FAQ schema<br>schema problems: Article without author |
| ripthebox.com | 88 | 20 | 200 | Organization, ContactPoint, WebSite, Article, FAQPage, Question, Answer | home schema has no sameAs<br>7 of 9 pages carry no Product/ItemList/Article/FAQ schema |
| tcgreleasedates.com | 85 | 106 | 200 | WebSite, Organization, BreadcrumbList, ListItem | home schema has no sameAs<br>24 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>12 pages show an answer date older than 3 days |
| compareempire.com | 89 | 577 | 200 | Organization, ContactPoint, WebSite, BreadcrumbList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>9 of 24 pages carry no Product/ItemList/Article/FAQ schema |
| kaeyoung.com | 0 | - | - |  | home returned 503 |
| scentcompare.app | 86 | 452 | 200 | Organization, WebSite, FAQPage, Question, Answer, Product, Brand, AggregateOffer | home schema has no sameAs<br>16 of 19 pages carry no Product/ItemList/Article/FAQ schema<br>1 pages show an answer date older than 3 days |
| www.camcompare.app | 86 | 723 | 200 | Organization, WebSite, FAQPage, Question, Answer, BreadcrumbList, ListItem, ItemList | home schema has no sameAs<br>17 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>2 pages show an answer date older than 3 days |

## GEO (worth citing once read)

| Site | GEO score | GEO findings |
|---|---|---|
| riftcompare.com | 90 | 6 of 6 product answer lines don't name the store ("$X at Store") |
| dexcompare.io | 90 | 3 of 3 product answer lines don't name the store ("$X at Store") |
| mtgcompare.app | 75 | 13 of 24 pages have no question heading or FAQ to quote<br>6 of 6 product answer lines don't name the store ("$X at Store") |
| opcompare.app | 65 | 13 of 24 pages have no question heading or FAQ to quote<br>2 of 6 product pages carry no fresh date (schema dateModified/priceValidUntil or a visible date within 3 days)<br>6 of 6 product answer lines don't name the store ("$X at Store") |
| tcgprices.app | 55 | 13 of 24 pages have no question heading or FAQ to quote<br>4 of 7 product pages have no FAQPage<br>4 of 7 product pages carry no fresh date (schema dateModified/priceValidUntil or a visible date within 3 days)<br>7 of 7 product answer lines don't name the store ("$X at Store") |
| lorcanacompare.com | 86 | 3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| gundamcompare.com | 61 | 9 of 16 pages have no question heading or FAQ to quote<br>2 of 2 product pages have no FAQPage<br>2 of 2 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| cyberpunkcompare.com | 71 | 8 of 19 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| ygocompare.com | 76 | 2 of 2 product pages have no FAQPage<br>2 of 2 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| swucompare.com | 75 | 9 of 18 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store") |
| www.fabcompare.app | 75 | 9 of 18 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store") |
| wargamecompare.com | 53 | 17 of 18 pages have no question heading or FAQ to quote<br>3 of 3 product pages have no FAQPage<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| brickcompare.app | 63 | 12 of 21 pages have no question heading or FAQ to quote<br>6 of 6 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| ripthebox.com | 65 | 4 of 9 pages have no question heading or FAQ to quote<br>home Organization has no logo + url<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| tcgreleasedates.com | 80 | home Organization has no logo + url<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| compareempire.com | 78 | 10 of 10 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| kaeyoung.com | 0 | site down |
| scentcompare.app | 63 | 15 of 19 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| www.camcompare.app | 53 | 21 of 24 pages have no question heading or FAQ to quote<br>3 of 3 product pages have no FAQPage<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |

## Buy links an AI shopping agent would hand out (sampled pages)

| Site | Buy links agents see | Tagged | eBay | TCGplayer | Amazon | Untagged example |
|---|---|---|---|---|---|---|
| riftcompare.com | 64 | 100% | 34/34 | 30/30 | - |  |
| dexcompare.io | 256 | 55% | 67/67 | 72/186 | 3/3 | `https://tcgplayer-cdn.tcgplayer.com/product/735498_in_1000x1000.jpg` |
| mtgcompare.app | 167 | 100% | 74/74 | 92/92 | 1/1 |  |
| opcompare.app | 247 | 100% | 146/146 | 101/101 | - |  |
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
| tcgreleasedates.com | 316 | 100% | 256/256 | 60/60 | - |  |
| compareempire.com | 62 | 100% | 46/46 | - | 16/16 |  |
| kaeyoung.com | 0 | - | - | - | - |  |
| scentcompare.app | 61 | 100% | 46/46 | - | 15/15 |  |
| www.camcompare.app | 58 | 100% | 58/58 | - | - |  |
