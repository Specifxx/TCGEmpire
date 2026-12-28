# AEO audit 2026-12-28

| Site | AEO score | Sitemap URLs | llms.txt | Schema types (sample) | Findings |
|---|---|---|---|---|---|
| riftcompare.com | 83 | 2596 | 200 | Organization, Person, Country, ContactPoint, WebSite, SearchAction, EntryPoint, ItemList | robots blocks sampled pages for meta-externalagent (3)<br>6 pages show an answer date older than 3 days |
| dexcompare.io | 95 | 168 | 200 | FAQPage, Question, Answer, Organization, ContactPoint, WebSite, SearchAction, EntryPoint | 2 pages show an answer date older than 3 days<br>duplicate titles: DexCompare — Pokémon sealed prices & stock from 960 stores |
| mtgcompare.app | 88 | 3103 | 200 | BreadcrumbList, ListItem, Organization, ContactPoint, WebSite, SearchAction, EntryPoint, Product | 5 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>3 pages show an answer date older than 3 days |
| opcompare.app | 74 | 1233 | 200 | Organization, Country, ContactPoint, WebSite, SearchAction, EntryPoint, ItemList, ListItem | robots blocks sampled pages for meta-externalagent (3)<br>11 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>5 pages show an answer date older than 3 days |
| tcgprices.app | 65 | 283 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, Product | robots blocks sampled pages for meta-externalagent (2)<br>10 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>3 of 3 product pages lack a dated price sentence under the h1<br>4 pages show an answer date older than 3 days |
| lorcanacompare.com | 84 | 225 | 200 | Organization, WebSite, SearchAction, ItemList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>5 of 19 pages carry no Product/ItemList/Article/FAQ schema<br>3 pages show an answer date older than 3 days<br>duplicate titles: Lorcana Booster Box Prices — 617 Stores | Lorcana Compare |
| gundamcompare.com | 77 | 1256 | 200 | Organization, WebSite, SearchAction, ItemList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>11 of 23 pages carry no Product/ItemList/Article/FAQ schema<br>3 of 4 product pages lack a dated price sentence under the h1<br>6 pages show an answer date older than 3 days |
| cyberpunkcompare.com | 84 | 54 | 200 | Organization, WebSite, SearchAction, ItemList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>8 of 18 pages carry no Product/ItemList/Article/FAQ schema<br>8 pages show an answer date older than 3 days<br>duplicate titles: Cyberpunk TCG Booster Box Prices | Cyberpunk Compare |
| ygocompare.com | 84 | 921 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, Product | home schema has no sameAs<br>5 of 20 pages carry no Product/ItemList/Article/FAQ schema<br>6 pages show an answer date older than 3 days<br>duplicate titles: Yu-Gi-Oh! Booster Box Prices — 613 Stores | YGO Compare |
| swucompare.com | 86 | 101 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, Product | 4 of 18 pages carry no Product/ItemList/Article/FAQ schema<br>7 pages show an answer date older than 3 days<br>duplicate titles: Star Wars Unlimited Booster Box Prices | SWUCompare |
| www.fabcompare.app | 86 | 164 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, Product | 4 of 18 pages carry no Product/ItemList/Article/FAQ schema<br>3 pages show an answer date older than 3 days<br>duplicate titles: Flesh and Blood Booster Box Prices — 283 Stores | FabCompare |
| wargamecompare.com | 89 | 2418 | 200 | FAQPage, Question, Answer, WebSite, Organization, BreadcrumbList, ListItem, Product | home schema has no sameAs<br>19 of 24 pages carry no Product/ItemList/Article/FAQ schema |
| brickcompare.app | 89 | 3084 | 200 | Organization, ContactPoint, WebSite, SearchAction, Product, Brand, AggregateOffer, FAQPage | home schema has no sameAs<br>18 of 24 pages carry no Product/ItemList/Article/FAQ schema |
| ripthebox.com | 88 | 20 | 200 | Organization, ContactPoint, WebSite, Article, FAQPage, Question, Answer | home schema has no sameAs<br>7 of 9 pages carry no Product/ItemList/Article/FAQ schema |
| tcgreleasedates.com | 85 | 110 | 200 | WebSite, Organization, BreadcrumbList, ListItem | home schema has no sameAs<br>24 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>14 pages show an answer date older than 3 days |
| compareempire.com | 89 | 571 | 200 | Organization, ContactPoint, WebSite, BreadcrumbList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>9 of 24 pages carry no Product/ItemList/Article/FAQ schema |
| kaeyoung.com | 0 | - | - |  | home returned 503 |
| scentcompare.app | 86 | 451 | 200 | Organization, WebSite, FAQPage, Question, Answer, Product, Brand, AggregateOffer | home schema has no sameAs<br>16 of 19 pages carry no Product/ItemList/Article/FAQ schema<br>1 pages show an answer date older than 3 days |
| www.camcompare.app | 80 | 2826 | 200 | Organization, WebSite, FAQPage, Question, Answer, BreadcrumbList, ListItem, ItemList | home schema has no sameAs<br>12 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>7 of 8 product pages lack a dated price sentence under the h1 |

## GEO (worth citing once read)

| Site | GEO score | GEO findings |
|---|---|---|
| riftcompare.com | 92 | no open data (/prices.json or Dataset schema) |
| dexcompare.io | 100 | clean |
| mtgcompare.app | 85 | 13 of 24 pages have no question heading or FAQ to quote |
| opcompare.app | 75 | 13 of 24 pages have no question heading or FAQ to quote<br>3 of 6 product pages carry no fresh date (schema dateModified/priceValidUntil or a visible date within 3 days) |
| tcgprices.app | 75 | 12 of 24 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store") |
| lorcanacompare.com | 86 | 3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| gundamcompare.com | 61 | 10 of 23 pages have no question heading or FAQ to quote<br>3 of 4 product pages have no FAQPage<br>4 of 4 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| cyberpunkcompare.com | 71 | 9 of 18 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| ygocompare.com | 76 | 3 of 3 product pages have no FAQPage<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| swucompare.com | 75 | 9 of 18 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store") |
| www.fabcompare.app | 75 | 9 of 18 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store") |
| wargamecompare.com | 63 | 24 of 24 pages have no question heading or FAQ to quote<br>3 of 3 product pages have no FAQPage<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| brickcompare.app | 73 | 18 of 24 pages have no question heading or FAQ to quote<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| ripthebox.com | 65 | 4 of 9 pages have no question heading or FAQ to quote<br>home Organization has no logo + url<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| tcgreleasedates.com | 80 | home Organization has no logo + url<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| compareempire.com | 88 | home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| kaeyoung.com | 0 | site down |
| scentcompare.app | 73 | 15 of 19 pages have no question heading or FAQ to quote<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| www.camcompare.app | 53 | 21 of 24 pages have no question heading or FAQ to quote<br>8 of 8 product pages have no FAQPage<br>8 of 8 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |

## Buy links an AI shopping agent would hand out (sampled pages)

| Site | Buy links agents see | Tagged | eBay | TCGplayer | Amazon | Untagged example |
|---|---|---|---|---|---|---|
| riftcompare.com | 53 | 100% | 30/30 | 23/23 | - |  |
| dexcompare.io | 121 | 100% | 64/64 | 54/54 | 3/3 |  |
| mtgcompare.app | 171 | 100% | 83/83 | 86/86 | 2/2 |  |
| opcompare.app | 212 | 100% | 141/141 | 71/71 | - |  |
| tcgprices.app | 0 | - | - | - | - |  |
| lorcanacompare.com | 0 | - | - | - | - |  |
| gundamcompare.com | 0 | - | - | - | - |  |
| cyberpunkcompare.com | 0 | - | - | - | - |  |
| ygocompare.com | 0 | - | - | - | - |  |
| swucompare.com | 0 | - | - | - | - |  |
| www.fabcompare.app | 0 | - | - | - | - |  |
| wargamecompare.com | 31 | 100% | 31/31 | - | - |  |
| brickcompare.app | 24 | 100% | 12/12 | - | 12/12 |  |
| ripthebox.com | 48 | 100% | 6/6 | 42/42 | - |  |
| tcgreleasedates.com | 318 | 100% | 256/256 | 62/62 | - |  |
| compareempire.com | 57 | 100% | 41/41 | - | 16/16 |  |
| kaeyoung.com | 0 | - | - | - | - |  |
| scentcompare.app | 38 | 100% | 23/23 | - | 15/15 |  |
| www.camcompare.app | 87 | 100% | 85/85 | - | 2/2 |  |
