# AEO audit 2026-12-19

| Site | AEO score | Sitemap URLs | llms.txt | Schema types (sample) | Findings |
|---|---|---|---|---|---|
| riftcompare.com | 74 | 2587 | 200 | Organization, Person, Country, ContactPoint, WebSite, SearchAction, EntryPoint, ItemList | robots blocks sampled pages for meta-externalagent (3)<br>2 of 6 product pages lack a dated price sentence under the h1<br>6 pages show an answer date older than 3 days |
| dexcompare.io | 88 | 1850 | 200 | FAQPage, Question, Answer, Organization, ContactPoint, WebSite, SearchAction, EntryPoint | 5 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>3 pages show an answer date older than 3 days |
| mtgcompare.app | 86 | 3259 | 200 | BreadcrumbList, ListItem, Organization, ContactPoint, WebSite, SearchAction, EntryPoint, Product | 5 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>6 pages show an answer date older than 3 days<br>duplicate titles: MTG tools: good price checker, value checker, eBay fees | MTG Compare |
| opcompare.app | 67 | 1255 | 200 | Organization, Country, ContactPoint, WebSite, SearchAction, EntryPoint, ItemList, ListItem | robots blocks sampled pages for meta-externalagent (3)<br>11 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>schema problems: Product without image<br>9 pages show an answer date older than 3 days |
| tcgprices.app | 74 | 2398 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, Product | robots blocks sampled pages for meta-externalagent (2)<br>9 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>4 pages show an answer date older than 3 days |
| lorcanacompare.com | 70 | 234 | 200 | Organization, WebSite, SearchAction, ItemList, ListItem, FAQPage, Question, Answer | robots blocks sampled pages for meta-externalagent (20)<br>home schema has no sameAs<br>5 of 19 pages carry no Product/ItemList/Article/FAQ schema<br>1 pages show an answer date older than 3 days<br>duplicate titles: Lorcana Booster Box Prices — 600 Stores | Lorcana Compare |
| gundamcompare.com | 77 | 1277 | 200 | Organization, WebSite, SearchAction, ItemList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>11 of 23 pages carry no Product/ItemList/Article/FAQ schema<br>2 of 4 product pages lack a dated price sentence under the h1<br>3 pages show an answer date older than 3 days |
| cyberpunkcompare.com | 84 | 60 | 200 | Organization, WebSite, SearchAction, ItemList, ListItem, FAQPage, Question, Answer | home schema has no sameAs<br>7 of 19 pages carry no Product/ItemList/Article/FAQ schema<br>5 pages show an answer date older than 3 days<br>duplicate titles: Cyberpunk TCG Booster Box Prices | Cyberpunk Compare |
| ygocompare.com | 84 | 941 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, BreadcrumbList | home schema has no sameAs<br>6 of 20 pages carry no Product/ItemList/Article/FAQ schema<br>4 pages show an answer date older than 3 days<br>duplicate titles: Yu-Gi-Oh! Booster Box Prices — 611 Stores | YGO Compare |
| swucompare.com | 86 | 100 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, Product | 4 of 17 pages carry no Product/ItemList/Article/FAQ schema<br>6 pages show an answer date older than 3 days<br>duplicate titles: Star Wars Unlimited Booster Box Prices | SWUCompare |
| www.fabcompare.app | 86 | 163 | 200 | Organization, WebSite, ItemList, ListItem, FAQPage, Question, Answer, Product | 4 of 18 pages carry no Product/ItemList/Article/FAQ schema<br>2 pages show an answer date older than 3 days<br>duplicate titles: Flesh and Blood Booster Box Prices — 279 Stores | FabCompare |
| wargamecompare.com | 60 | 2431 | 200 | FAQPage, Question, Answer, WebSite, Organization, BreadcrumbList, ListItem, Product | robots blocks sampled pages for meta-externalagent (25)<br>wargamecompare.vercel.app answers 200 (no redirect)<br>home schema has no sameAs<br>19 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>3 of 3 product pages lack a dated price sentence under the h1<br>2 pages show an answer date older than 3 days |
| brickcompare.app | 89 | 3167 | 200 | Organization, ContactPoint, WebSite, SearchAction, Product, Brand, AggregateOffer, FAQPage | home schema has no sameAs<br>18 of 24 pages carry no Product/ItemList/Article/FAQ schema |
| ripthebox.com | 88 | 19 | 200 | Organization, ContactPoint, WebSite, Article, FAQPage, Question, Answer | home schema has no sameAs<br>7 of 9 pages carry no Product/ItemList/Article/FAQ schema |
| tcgreleasedates.com | 86 | 220 | 200 | WebSite, Organization, BreadcrumbList, ListItem, Product, AggregateOffer, FAQPage, Question | home schema has no sameAs<br>14 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>4 pages show an answer date older than 3 days |
| compareempire.com | 98 | 1906 | 200 | Organization, ContactPoint, WebSite, BreadcrumbList, ListItem, FAQPage, Question, Answer | home schema has no sameAs |
| kaeyoung.com | 0 | - | - |  | home returned 503 |
| scentcompare.app | 74 | 593 | 200 | Organization, WebSite, FAQPage, Question, Answer, Product, Brand, AggregateOffer | scentcompare-pi.vercel.app answers 200 (no redirect)<br>home schema has no sameAs<br>18 of 21 pages carry no Product/ItemList/Article/FAQ schema<br>3 of 3 product pages lack a dated price sentence under the h1<br>1 pages show an answer date older than 3 days |
| www.camcompare.app | 80 | 2853 | 200 | Organization, WebSite, FAQPage, Question, Answer, BreadcrumbList, ListItem, ItemList | home schema has no sameAs<br>14 of 24 pages carry no Product/ItemList/Article/FAQ schema<br>4 of 6 product pages lack a dated price sentence under the h1 |

## GEO (worth citing once read)

| Site | GEO score | GEO findings |
|---|---|---|
| riftcompare.com | 82 | 2 of 6 product answer lines don't name the store ("$X at Store")<br>no open data (/prices.json or Dataset schema) |
| dexcompare.io | 90 | 1 of 3 product answer lines don't name the store ("$X at Store") |
| mtgcompare.app | 75 | 14 of 24 pages have no question heading or FAQ to quote<br>3 of 6 product answer lines don't name the store ("$X at Store") |
| opcompare.app | 65 | 13 of 24 pages have no question heading or FAQ to quote<br>3 of 6 product pages have no FAQPage<br>2 of 6 product pages carry no fresh date (schema dateModified/priceValidUntil or a visible date within 3 days) |
| tcgprices.app | 75 | 14 of 24 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store") |
| lorcanacompare.com | 61 | 8 of 19 pages have no question heading or FAQ to quote<br>3 of 3 product pages have no FAQPage<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| gundamcompare.com | 61 | 12 of 23 pages have no question heading or FAQ to quote<br>3 of 4 product pages have no FAQPage<br>4 of 4 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| cyberpunkcompare.com | 71 | 10 of 19 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| ygocompare.com | 61 | 10 of 20 pages have no question heading or FAQ to quote<br>2 of 2 product pages have no FAQPage<br>2 of 2 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord) |
| swucompare.com | 75 | 9 of 17 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store") |
| www.fabcompare.app | 75 | 9 of 18 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store") |
| wargamecompare.com | 53 | 24 of 24 pages have no question heading or FAQ to quote<br>3 of 3 product pages have no FAQPage<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| brickcompare.app | 73 | 18 of 24 pages have no question heading or FAQ to quote<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| ripthebox.com | 80 | home Organization has no logo + url<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| tcgreleasedates.com | 80 | home Organization has no logo + url<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| compareempire.com | 88 | home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| kaeyoung.com | 0 | site down |
| scentcompare.app | 63 | 17 of 21 pages have no question heading or FAQ to quote<br>3 of 3 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |
| www.camcompare.app | 53 | 21 of 24 pages have no question heading or FAQ to quote<br>6 of 6 product pages have no FAQPage<br>6 of 6 product answer lines don't name the store ("$X at Store")<br>home Organization has no sameAs (needs real profiles: Instagram, Reddit, X, Discord)<br>no open data (/prices.json or Dataset schema) |

## Buy links an AI shopping agent would hand out (sampled pages)

| Site | Buy links agents see | Tagged | eBay | TCGplayer | Amazon | Untagged example |
|---|---|---|---|---|---|---|
| riftcompare.com | 79 | 100% | 26/26 | 23/23 | 30/30 |  |
| dexcompare.io | 90 | 100% | 45/45 | 30/30 | 15/15 |  |
| mtgcompare.app | 153 | 100% | 75/75 | 64/64 | 14/14 |  |
| opcompare.app | 215 | 100% | 144/144 | 71/71 | - |  |
| tcgprices.app | 0 | - | - | - | - |  |
| lorcanacompare.com | 0 | - | - | - | - |  |
| gundamcompare.com | 0 | - | - | - | - |  |
| cyberpunkcompare.com | 0 | - | - | - | - |  |
| ygocompare.com | 0 | - | - | - | - |  |
| swucompare.com | 0 | - | - | - | - |  |
| www.fabcompare.app | 0 | - | - | - | - |  |
| wargamecompare.com | 32 | 100% | 32/32 | - | - |  |
| brickcompare.app | 149 | 100% | 137/137 | - | 12/12 |  |
| ripthebox.com | 64 | 100% | 8/8 | 56/56 | - |  |
| tcgreleasedates.com | 139 | 100% | 112/112 | 27/27 | - |  |
| compareempire.com | 65 | 98% | 52/52 | - | 12/13 | `https://www.amazon.co.uk/s?k=LEGO%20Bluey&#x27;s%20Family%20House%2011203&tag=compareempi0` |
| kaeyoung.com | 0 | - | - | - | - |  |
| scentcompare.app | 43 | 100% | 28/28 | - | 15/15 |  |
| www.camcompare.app | 76 | 100% | 74/74 | - | 2/2 |  |
