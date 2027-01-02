// Central config for the Australian retailers we compare. Used by both the price
// importer (scripts/import-prices.ts via src/lib/price-import.ts) and the UI.
//
// POSTAGE: the shippingFlatCents / freeOverCents / shippingNote below are
// hand-typed GUESSES and are no longer what the site shows. Since 2026-09-25
// every store's postage is MEASURED from its own checkout
// (scripts/probe-shipping-rates.ts → src/lib/shipping-rates.json, read through
// src/lib/shipping.ts), after an Adelaide customer was shown $2 in Best Basket
// for a store that charges $20. The one-card guess was too low at 25 of the 27
// AU stores measured, and not one guessed AU free-over threshold was right.
// They remain only as the labelled ("est.") fallback for a store the probe
// could not measure, and freeOverCents is not applied even then. Do not read
// these fields for display or pricing; call shippingFor() / shippingNoteFor().

export interface RetailerInfo {
  key: string;
  name: string;
  base: string; // origin, no trailing slash
  collections: string[]; // Shopify collection handles holding Riftbound singles
  // GUESSES, kept only as the "est." fallback for a store with no measured
  // postage (lib/shipping.ts). Measured stores never use them.
  shippingFlatCents: number; // guessed postage per order — charged, labelled "est.", for an unmeasured store
  freeOverCents: number; // guessed free-shipping threshold — recorded, NEVER applied (no AU guess survived measurement)
  // The page the store asked its profile's "Visit" button to open, as an ordinary link (lib/store-visit.ts).
  // Only for a store that pays us nothing; omitted = its home page.
  visitPath?: string;
  shippingNote: string; // the guess as text — not displayed; the probe compares against it
  // Market the store serves. Omitted = "AU" (the original Australian stores).
  // US/UK/SG/CA stores are scraped with ?country=US/GB/SG/CA and priced in
  // USD/GBP/SGD/CAD.
  //
  // "EU" is a MARKET, not a country: eurozone stores are all scraped with
  // ?country=ES (isoCountry("EU") — see lib/country.ts's EU_ANCHOR_ISO) whatever
  // member state they are actually in, because Shopify Markets needs one ISO
  // country and every eurozone store quotes the same EUR price across the single
  // market. A store whose Shopify Markets does NOT cover Spain will silently
  // serve some other currency to that request, which is why every EU entry below
  // has to clear scripts/probe-eu-stores.ts's currency proof before it is added.
  //
  // eBay runs for AU + US daily; UK, SG and EU take turns one per day (see
  // EBAY_ALWAYS_MARKETS / EBAY_ROTATING_MARKETS in price-import.ts).
  country?: "AU" | "US" | "UK" | "SG" | "CA" | "EU";
  // Storefront platform. Omitted = "shopify", which every store here was until
  // 2026-08-23 — the importer's whole discovery path was built around Shopify's
  // /collections/<handle>/products.json.
  //
  // "woocommerce" reads the WordPress Store API instead (/wp-json/wc/store/v1 —
  // see lib/woocommerce.ts). This is NOT cosmetic metadata: pointing the Shopify
  // path at a Woo store does not fail, it silently finds nothing, which is the
  // trap lib/pending-platforms.ts's header describes. Get it wrong and the store
  // gets a page on /stores/tracked that never shows a price.
  //
  // Verify a store's platform with the matching probe before setting this —
  // scripts/probe-eu-stores.ts for Shopify, scripts/probe-woocommerce-stores.ts
  // for Woo — rather than inferring it from the domain or the theme.
  //
  // "cardhive" is ONE store's own Firebase shop (The Card Hive), read from its
  // public Firestore `shop` list and matched by Riot's card picture — see
  // lib/cardhive.ts. Singles and (since 2026-12-18) its sealed stock.
  //
  // "bigcommerce" and "shopware" read the store's server-rendered category
  // pages (lib/storefront-html.ts, 2026-11-04): `collections` are then the
  // category PATHS holding singles ("/tcgs/riftbound/riftbound-singles/"), and
  // `sealedCollections` the paths the sealed importer reads. A theme that draws
  // its grid in the browser cannot be read; the probe
  // (scripts/probe-html-stores.ts) proves a store before it is added.
  //
  // "squarespace" reads the shop's `?format=json` view (lib/squarespace.ts,
  // 2026-11-27), which Squarespace's default robots.txt disallows: it is read
  // ONLY with the owner's written yes recorded in `squarespaceConsent`.
  // `sealedCollections` are then the shop paths ("/shop/other-tcgs/riftbound").
  platform?: "shopify" | "woocommerce" | "cardhive" | "bigcommerce" | "shopware" | "squarespace" | "googlefeed";
  // "googlefeed" (2026-12-18) reads the shop's Google Merchant feed at `feed` (lib/googlefeed-store.ts,
  // lib/google-shopping-feed.ts), singles only: the sealed importer skips it. `feedProductType` keeps only items whose
  // own product_type starts with it ("Singles"). The title matcher decides every printing.
  feed?: string;
  feedProductType?: string;
  // Squarespace only: who said yes to reading ?format=json, when and how
  // ("2026-11-27, Mike (owner), email to riftcompare@"). Without it the
  // adapter refuses the store.
  squarespaceConsent?: string;
  // BigCommerce / Shopware / Squarespace only: category paths holding Riftbound SEALED product,
  // read by lib/sealed-import.ts (the Shopify path discovers these itself).
  sealedCollections?: string[];
  // The currency the storefront actually CHARGES, when it is not the market's
  // own. Omitted = currencyOf(country). Shopify Markets converts for most
  // stores, but not all: Sky Fox Games returned the same CAD prices for
  // ?country=US and ?country=CA, and they were published as US$ for ten days.
  // lib/offer-currency.ts refuses any price whose store currency differs from
  // the market it would be shown in; tests/offer-currency.test.ts fails if a
  // store is configured into a market it cannot price in.
  currency?: string;
  // SEALED ONLY. The store's theme can lock an orderable-looking product to
  // in-store purchase, which neither its products.json `available` nor its
  // schema.org can show — Thistle Tavern's "In-store only" Radiance boxes read
  // available=true in both while the page had no buy button (2026-10-15;
  // DECISIONS.md "Thistle Tavern: in-store only, shown as open"). When set, the
  // sealed importer re-reads each in-stock sealed row's product page for this
  // store and marks it not in stock if the page is locked (isPurchaseLocked in
  // lib/sealed-stores.ts). It costs one page read per sealed product per run, so
  // set it only on a store whose theme has actually been seen doing this.
  purchaseLockPages?: boolean;
}

export const RETAILERS: Record<string, RetailerInfo> = {
  cherry: {
    key: "cherry",
    name: "Cherry Collectables",
    base: "https://www.cherrycollectables.com.au",
    collections: ["riftbound-singles"],
    shippingFlatCents: 395,
    freeOverCents: 5000,
    shippingNote: "est. $3.95 tracked · free over $50",
  },
  ozzie: {
    key: "ozzie",
    name: "Ozzie Collectables",
    base: "https://www.ozziecollectables.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 350,
    freeOverCents: 6000,
    shippingNote: "est. $3.50 · free over $60",
  },
  finalboss: {
    key: "finalboss",
    name: "The Final Boss Collectables",
    base: "https://thefinalbosscollectables.com.au",
    collections: ["riftbound-tcg-singles"],
    shippingFlatCents: 199,
    freeOverCents: 3000,
    shippingNote: "est. $1.99 letter · free over $30",
  },
  plenty: {
    key: "plenty",
    name: "Plenty of Games",
    base: "https://plenty-of-games-au.myshopify.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 250,
    freeOverCents: 8000,
    shippingNote: "est. $2.50 · free over $80",
  },
  adventurers: {
    key: "adventurers",
    name: "The Adventurers Guild",
    base: "https://www.theadventurersguild.com.au",
    collections: ["riftbound-singles"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  },
  // NOTE: General Games' product feed reports every item as out-of-stock
  // (a platform quirk), so it's excluded to honour the "no out-of-stock" rule.
  // Re-add here if they expose reliable stock, or to show their prices anyway.
  manamarket: {
    key: "manamarket",
    name: "Mana Market",
    base: "https://manamarket.com.au",
    collections: ["riftbound-singles"],
    shippingFlatCents: 150,
    freeOverCents: 3000,
    shippingNote: "est. $1.50 · free over $30",
  },
  cardbot: {
    key: "cardbot",
    name: "Cardbot",
    base: "https://cardbot.com.au",
    collections: ["riftbound-origins-singles"],
    shippingFlatCents: 150,
    freeOverCents: 3000,
    shippingNote: "est. $1.50 · free over $30",
  },
  // Domain-only entries: collections are auto-discovered from each store's sitemap
  // (handles vary, e.g. "riftbound-singles-4-or-more", "riftbound-league-of-legends-tcg").
  ggadelaide: {
    key: "ggadelaide",
    name: "Good Games Adelaide",
    base: "https://ggadelaide.com.au",
    collections: [],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  },
  mintcollectables: {
    key: "mintcollectables",
    name: "Mint Collectables",
    base: "https://mintcollectables.com.au",
    collections: [],
    shippingFlatCents: 150,
    freeOverCents: 3000,
    shippingNote: "est. $1.50 · free over $30",
  },
  cardhub: {
    key: "cardhub",
    name: "The Card Hub Australia",
    base: "https://thecardhubaustralia.com.au",
    collections: [],
    shippingFlatCents: 200,
    freeOverCents: 4000,
    shippingNote: "est. $2.00 · free over $40",
  },
  pokebox: {
    key: "pokebox",
    name: "PokéBox",
    base: "https://www.pokebox.com.au",
    collections: [],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  },
  spellroo: {
    key: "spellroo",
    name: "Spellroo Gaming",
    base: "https://spellroogaming.com.au",
    collections: ["riftbound-league-of-legends-tcg-singles"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  },
  spindown: {
    key: "spindown",
    name: "Spindown",
    base: "https://spindown.com.au",
    collections: ["riftbound-league-of-legends"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  },
  gamesarena88: {
    key: "gamesarena88",
    name: "88 Games Arena",
    base: "https://www.88gamesarena.com.au",
    collections: ["riftbound-singles-australia-88-games-arena"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. $2.50 · free over $50",
  },
  elementalarcade: {
    key: "elementalarcade",
    name: "Elemental Arcade",
    base: "https://elementalarcade.com.au",
    collections: ["riftbound-tcg-singles"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  },
  // Official Riftbound Gaming Network store (Springwood NSW); Shopify with a live
  // Riftbound singles + sealed collection.
  flukeandbox: {
    key: "flukeandbox",
    name: "Fluke & Box",
    base: "https://www.flukeandbox.com",
    collections: ["riftbound-tcg"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. $2.50 · free over $50",
  },
  // Real Brompton, SA business (Troll Aus Pty Ltd); confirmed Shopify with a
  // live riftbound-singles collection of collector-numbered cards, AUD
  // confirmed on a live product page, when verified 2026-09-05.
  trollaustralia: {
    key: "trollaustralia",
    name: "Troll Australia",
    base: "https://www.trollaustralia.com.au",
    collections: ["riftbound-singles"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  },

  // ---- Registry sweep (2026-09-09, scripts/sweep-registry.ts) — the AU market's
  // stores had never been checked against the official Riftbound retailer
  // registry (api.riftbound.uvsgames.com/api/v2/game-stores/), only found by
  // ad-hoc web search. 119 untracked registry domains probed, 10 cleared
  // MIN_SINGLES_FOR_STORE (see lib/woocommerce.ts) with a proven AUD price.
  // One registry hit, plentyofgames.com.au, was excluded as a duplicate: it
  // serves the exact same catalog (identical Shopify product IDs) as the
  // already-tracked "plenty" entry's plenty-of-games-au.myshopify.com domain —
  // same merchant, two domains, so adding it would double-count one store's
  // stock. General Games Chirnside Park (generalgames.com.au) is NOT the same
  // store as the "General Games' product feed reports out-of-stock" quirk
  // noted above manamarket — that note is misattributed to a different store;
  // this one's feed proved 868 real in-stock singles live on this sweep.
  turnordergames: {
    key: "turnordergames",
    name: "Turn Order Games",
    base: "https://turnordergames.com.au",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // registry sweep 2026-09-09: 1242 in-stock singles, cur=AUD
  thegamesdistrict: {
    key: "thegamesdistrict",
    name: "The Games District",
    base: "https://thegamesdistrict.com",
    collections: ["all-riftbound-singles", "riftbound-single"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // registry sweep 2026-09-09: 1211 in-stock singles, cur=AUD
  generalgames: {
    key: "generalgames",
    name: "General Games Chirnside Park",
    base: "https://generalgames.com.au",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // registry sweep 2026-09-09: 868 in-stock singles, cur=AUD
  trollaustraliamelb: {
    key: "trollaustraliamelb",
    name: "Troll Aus Melbourne",
    base: "https://trollaustraliamelb.com.au",
    collections: ["riftbound-origins", "riftbound-singles"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // registry sweep 2026-09-09: 758 in-stock singles, cur=AUD
  shuffleandcutgames: {
    key: "shuffleandcutgames",
    name: "Shuffle n Cut Melbourne",
    base: "https://shuffleandcutgames.com",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // registry sweep 2026-09-09: 757 in-stock singles, cur=AUD
  inngames: {
    key: "inngames",
    name: "Inn Games",
    base: "https://inngames.com.au",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // registry sweep 2026-09-09: 647 in-stock singles, cur=AUD
  obsessiongaming: {
    key: "obsessiongaming",
    name: "Obsession Gaming",
    base: "https://obsessiongaming.com.au",
    collections: ["riftbound-singles", "riftbound-leauge-of-legends-starter-decks"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // registry sweep 2026-09-09: 494 in-stock singles, cur=AUD
  reefsidegames: {
    key: "reefsidegames",
    name: "Reefside Games",
    base: "https://reefsidegames.com.au",
    collections: ["riftbound", "riftbound-singles"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // registry sweep 2026-09-09: 14 in-stock singles, cur=AUD
  acecollectibles: {
    key: "acecollectibles",
    name: "Ace Collectibles",
    base: "https://acecollectibles.com.au",
    collections: ["riftbound-singles", "riftbound"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // registry sweep 2026-09-09: 11 in-stock singles, cur=AUD
  quackopens: {
    key: "quackopens",
    name: "Quack Opens",
    base: "https://www.quackopens.com.au",
    visitPath: "/collections/riftbound-singles", // the owner's request, 2026-12-24
    // The store shelves Riftbound in ONE mixed collection — singles and sealed
    // together — so there is no `-singles` handle to point at. That is fine and
    // deliberately not worked around: resolveCardId only ever matches a real
    // card, so the sealed rows in here simply find no card and are dropped,
    // while importSealed picks them up through its own path.
    collections: ["riftbound"],
    // Verified against the store's own published policy page 2026-09-20 (their
    // /policies/shipping-policy FAQ): "flat rate shipping: Standard bubble
    // mailer: $10 (singles orders)". Australia only — they state explicitly
    // that they do not ship internationally.
    shippingFlatCents: 1000,
    // 0 = NO free-shipping threshold (lib/basket.ts's documented sentinel), not
    // "unknown". Their policy page lists three flat rates and no free tier, so
    // inventing one would make the Best Basket optimiser route orders to this
    // store on postage it would never actually waive.
    freeOverCents: 0,
    shippingNote: "flat $10 bubble mailer · no free-shipping threshold",
  }, // suggested by the store owner via /stores/suggest 2026-09-20; probed live the same day: 986 products in /collections/riftbound, products.json 200 with ?country=AU, robots.txt Allow: /

  // ---- Added 2026-10-16, store audit (registry sweep + research; DECISIONS.md,
  // "The store audit"). Each one's live feed was run through resolveCardId()
  // against the catalogue snapshot; the figure is in-stock singles, matched.
  // Postage is measured (shipping-rates.json); the flat figure is only the
  // labelled fallback.
  // Swan View WA; 1,513 in stock, 98% matched.
  eternalmagic: {
    key: "eternalmagic",
    name: "Eternal Magic",
    base: "https://eternalmagic.cc",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. $8.00",
  },
  // Thomastown VIC; 1,272 in stock, 99% matched.
  blacklistcards: {
    key: "blacklistcards",
    name: "Blacklist Cards",
    base: "https://blacklistcards.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. $8.00",
  },
  // Melbourne; 237 in stock, 99% matched.
  crithit: {
    key: "crithit",
    name: "Crit Hit",
    base: "https://crithit.com.au",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. $8.00",
  },
  // Wynnum QLD; 189 in stock, 94% matched.
  raptorgames: {
    key: "raptorgames",
    name: "Raptor Games",
    base: "https://raptorgames.com",
    collections: ["riftbound-league-of-legends-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. $8.00",
  },

  // Store audit, 2026-10-16, second batch (the rest of the registry sweep).
  // Orange NSW; 547 in stock, 99% matched.
  turtletcg: {
    key: "turtletcg",
    name: "Turtle TCG",
    base: "https://turtletcg.com.au",
    collections: ["riftbound-league-of-legends-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. $8.00",
  },
  // Port Macquarie NSW; 353 in stock, 99% matched.
  oneplacetcs: {
    key: "oneplacetcs",
    name: "One Place Trading Card Store",
    base: "https://oneplacetcs.com.au",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. $8.00",
  },
  // Bayswater VIC; 266 in stock, 80% matched.
  kollecter: {
    key: "kollecter",
    name: "Kollecter",
    base: "https://kollecter.com.au",
    collections: ["riftbound-singles-all", "riftbound-singles-spiritforged", "riftbound-singles-unleashed"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. $8.00",
  },
  // Northcote VIC; 145 in stock, all matched.
  thecardcave: {
    key: "thecardcave",
    name: "The Card Cave",
    base: "https://thecardcave.com.au",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. $8.00",
  },
  // Card Critter (cardcritter.com.au), asked to be listed by email 2026-12; vetting passed 18 Dec (trading since Sept
  // 2026, ACN 661 621 290). A custom shop with no public product JSON: read from the Google Merchant feed it publishes
  // (platform "googlefeed"), Riftbound singles only, matched by title. One feed item per copy ("?copy=85"); the
  // importer keeps the best one per card. Postage A$2.50 from the feed's own g:shipping.
  cardcritter: {
    key: "cardcritter",
    name: "Card Critter",
    base: "https://cardcritter.com.au",
    collections: [],
    platform: "googlefeed",
    feed: "https://cardcritter.com.au/feeds/google-merchant.xml",
    feedProductType: "Singles",
    shippingFlatCents: 250,
    freeOverCents: 0,
    shippingNote: "est. $2.50",
  },

  // ---- United States stores (country: "US"; prices in USD; uses eBay US) --------
  // The US market is much deeper — these carry thousands of in-stock singles between
  // them. Collections are mostly auto-discovered; an explicit singles handle is given
  // as a fallback. Shipping figures are USD estimates.
  bardsandcards: {
    key: "bardsandcards",
    name: "Bards & Cards",
    base: "https://singles.bardsandcards.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 100,
    freeOverCents: 3000,
    shippingNote: "est. US$1.00 · free over US$30",
    country: "US",
  },
  mythicstore: {
    key: "mythicstore",
    name: "The Mythic Store",
    base: "https://themythicstore.com",
    collections: ["riftbound-origins-singles"],
    shippingFlatCents: 199,
    freeOverCents: 5000,
    shippingNote: "est. US$1.99 · free over US$50",
    country: "US",
  },
  danireon: {
    key: "danireon",
    name: "Danireon Cards & Games",
    base: "https://www.danireon.com",
    collections: ["riftbound-tcg-singles"],
    shippingFlatCents: 499,
    freeOverCents: 10000,
    shippingNote: "est. US$4.99 · free over US$100",
    country: "US",
  },
  punkouter: {
    key: "punkouter",
    name: "PunkOuter Games",
    base: "https://punkouter.com",
    collections: ["riftbound-singles-in-stock"],
    shippingFlatCents: 150,
    freeOverCents: 4000,
    shippingNote: "est. US$1.50 · free over US$40",
    country: "US",
  },
  geargaming: {
    key: "geargaming",
    name: "Gear Gaming",
    base: "https://bentonville.geargamingstore.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. US$2.00 · free over US$50",
    country: "US",
  },
  // Also trades as "Game Grid Lehi" (Lehi, UT) — same store.gglehi.com storefront,
  // reconfirmed during the 2026-07 US batch research (which independently proposed
  // it as a "new" store under that name — same domain, so kept as one entry rather
  // than duplicated). Display name left as the original since it's already live;
  // the second singles handle found in that pass was added as an extra fallback.
  gglegends: {
    key: "gglegends",
    name: "GG Legends",
    base: "https://store.gglehi.com",
    collections: ["riftbound-singles", "riftbound-singles-2-4"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  },
  stompinggrounds: {
    key: "stompinggrounds",
    name: "Stomping Grounds TCG",
    base: "https://singles.stompinggroundstcg.com",
    collections: ["riftbound-league-of-legends"],
    shippingFlatCents: 199,
    freeOverCents: 3500,
    shippingNote: "est. US$1.99 · free over US$35",
    country: "US",
  },
  cardboardanddie: {
    key: "cardboardanddie",
    name: "Cardboard and Die",
    base: "https://cardboardanddie.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 150,
    freeOverCents: 4000,
    shippingNote: "est. US$1.50 · free over US$40",
    country: "US",
  },
  mistymountain: {
    key: "mistymountain",
    name: "Misty Mountain Games",
    base: "https://www.mistymountaingames.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. US$2.00 · free over US$50",
    country: "US",
  },
  npcollectibles: {
    key: "npcollectibles",
    name: "NP Collectibles",
    base: "https://npcollectibles.com",
    collections: ["riftbound-origin-singles"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. US$2.00 · free over US$50",
    country: "US",
  },
  capefear: {
    key: "capefear",
    name: "Cape Fear Collectibles",
    base: "https://www.capefearcollectibles.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. US$2.00 · free over US$50",
    country: "US",
  },
  hobbiesville: {
    key: "hobbiesville",
    name: "Hobbiesville",
    base: "https://hobbiesville.com",
    collections: ["riftbound-singles-league-of-legends-tcg"],
    shippingFlatCents: 499,
    freeOverCents: 17500,
    shippingNote: "est. US$4.99 · free over US$175",
    country: "US",
  },
  mysterymtg: {
    key: "mysterymtg",
    name: "Mystery MTG",
    base: "https://mysterymtg.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 150,
    freeOverCents: 4000,
    shippingNote: "est. US$1.50 · free over US$40",
    country: "US",
  },
  // Verified real US LGS with a dedicated Riftbound singles collection, added to close
  // the AU-vs-US in-stock-listing gap — the US market is our biggest by revenue but
  // the deepest US Shopify stores had thinned out (several configured above turned out
  // to only carry sealed/accessories, matching zero singles).
  onestoptcg: {
    key: "onestoptcg",
    name: "OneStopTCG",
    base: "https://onestoptcg.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. US$2.00 · free over US$50",
    country: "US",
  },
  // Second verified batch (user-supplied leads, each confirmed real + US + a live
  // Riftbound collection before adding — several other leads from the same batch were
  // dropped: unverifiable domains, sealed/event-only collections, non-Shopify platforms
  // (CoolStuffInc, CardTrader), non-US (Universe TCG is Barcelona-based), or — despite
  // passing the initial verification — came back with a near-empty/all-unmatched
  // catalogue on the first live scrape (Common Ground Games, Riftgate, Alchemist's
  // Refuge, Unplugged Gaming all had real "Riftbound" collections that turned out to
  // be sealed/accessories, not singles) and were removed again.
  onboardgaming: {
    key: "onboardgaming",
    name: "On-Board Gaming",
    base: "https://on-boardgaming.com",
    collections: ["riftbound"],
    shippingFlatCents: 300,
    freeOverCents: 6000,
    shippingNote: "est. US$3.00 · free over US$60",
    country: "US",
  },
  pokeboxusa: {
    key: "pokeboxusa",
    name: "PokeBox USA",
    base: "https://www.pokeboxusa.com",
    collections: ["riftbound-league-of-legends-tcg-single-cards"],
    shippingFlatCents: 300,
    freeOverCents: 15000,
    shippingNote: "est. US$3.00 · free over US$150",
    country: "US",
  },
  // ---- Third verified batch (2026-07 US research pass, 12 stores) --------------
  // Confirmed real + US-based (physical address confirmed on the merchant's own
  // /policies/contact-information or equivalent — deliberately NOT Shopify's
  // window.Shopify.currency/country, which geolocates to the VISITOR and is
  // unreliable for market assignment) with live Riftbound listings in USD.
  // Collection handles are fallback hints only — discoverRiftboundCollections()
  // auto-discovers the real set from each store's sitemap at import time; these
  // just seed it in case discovery misses a handle (see price-import.ts).
  //
  // Shipping figures are UNVERIFIED PLACEHOLDER estimates (matching the file's
  // common US default of US$2.50 · free over US$50) — pulling each store's real
  // shipping-policy page requires live network access this pass didn't have.
  // None of these 12 are in STORES_WITH_POLICY below; add them there (with a real
  // number here) once someone confirms a policy page. Verify collections/stock via
  // `npx tsx scripts/probe-us-stores.ts` before trusting these figures further.
  knightandday: {
    key: "knightandday",
    name: "Knight and Day Games",
    base: "https://knightanddaygames.com",
    // UNRESOLVED location: the storefront's Shopify backend is
    // the-gaming-goat-schaumburg-il.myshopify.com and its in-store locator says
    // "Town Square" — real US business, but the exact current city/state couldn't
    // be confirmed without live network access. Flagging per the research brief
    // rather than guessing; re-verify before treating the name/location as final.
    collections: ["riftbound-singles"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  },
  grognardgames: {
    key: "grognardgames",
    name: "Grognard Games",
    base: "https://grognardgames.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  },
  vegassingles: {
    key: "vegassingles",
    name: "Vegas Singles",
    base: "https://vegas.singles",
    collections: ["riftbound-singles"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  },
  shippintexas: {
    key: "shippintexas",
    name: "Shippin Texas",
    base: "https://shippintexas.com",
    collections: ["riftbound-singles", "league-of-legends-riftbound"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  },
  nerdmerchant: {
    key: "nerdmerchant",
    name: "The Nerd Merchant",
    base: "https://thenerdmerchant.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  },

  // Also carries several set-specific/sealed/accessory collections (boxes, champion
  // decks, packs, playmats, sleeves, a Vendetta-specific collection) — omitted below
  // since this field is singles-only fallback; sealed-import.ts discovers those
  // independently via its own sitemap scan.
  manyrealms: {
    key: "manyrealms",
    name: "Many Realms",
    base: "https://manyrealms.com",
    collections: ["riftbound-singles", "riftbound-league-of-legends"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  },
  phantasma: {
    key: "phantasma",
    name: "Phantasma",
    base: "https://phantasmalv.com",
    collections: ["riftbound-singles", "riftbound"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  },
  // ---- Researched and rejected (US) — do NOT re-add without new evidence -------
  // Registry sweep (2026-09-09): 1,600 untracked US registry domains probed
  // beyond this hand-built list; 1,568 rejected (thin/no-stock/robots/wrong
  // platform/unreachable) or already tracked under another domain. Full
  // per-store verdicts in scratch/sweep-registry.json; re-run
  // scripts/sweep-registry.ts --markets US before re-researching any of them by hand.
  //
  // Consolidated here (instead of scattered per-batch) so this is one place to
  // check before re-researching any of these. From the 2026-07 US batch:
  //   - empiretradings.com          — Ottawa, Canada (not US).
  //   - toysnowman.com              — Montreal, Canada (not US).
  //   - screenfreegames.com         — BC/Alberta, Canada (not US).
  //   - shop.espercardsandgames.com — Toronto, Canada (not US).
  //   - cardboyz.com                — Shopify collection exists but zero products.
  //   - redsuncollectables.com      — UK company (VAT-registered) with a live
  //     Riftbound singles catalogue — a UK candidate, not US. Logged here as a UK
  //     lead for whoever next does a UK batch; not added to this file.
  //   - Card Kingdom (cardkingdom.com) — checked, MTG-only, no Riftbound. Listed so
  //     nobody re-checks it.
  //   - Star City Games (starcitygames.com) — checked via web search (this sandbox
  //     can't fetch the site directly): their Terms & Conditions explicitly
  //     prohibit "any computerized or automated program... to access, extract,
  //     download, scrape, data mine... materials, data, or information on any Star
  //     City website" without prior written consent. NOT permitted — do not build
  //     an adapter for this without written consent from Star City Games first,
  //     regardless of how valuable the catalogue is. Re-check
  //     help.starcitygames.com/terms-and-conditions directly if this needs
  //     revisiting.
  //   - Troll and Toad (trollandtoad.com) — confirmed via web search still down for
  //     a warehouse move/relaunch ("orders paused... soft-reopening phase") as of
  //     this pass; revisit later, not a rejection.
  //
  // ---- Non-Shopify custom-adapter candidates — NOT implemented this pass -------
  // CoolStuffInc and Trading Card Planet (bespoke platforms, no Shopify
  // products.json feed) plus a confirmed Crystal-Commerce long tail (Amazing
  // Discoveries Tucson, Brute Force Games, The Wasteland Gaming, Nerd Rage
  // Gaming, The Games Cube, Cardboard Castle Games, Darkhound Game Center, and
  // one unidentified-platform lead, Grand J Games) each need their own adapter
  // and a robots.txt/ToS check first — genuinely not done, not just deferred.
  // Full detail (confirmed URLs, locations, confidence per store) now lives in
  // src/lib/pending-platforms.ts as structured data instead of prose here —
  // see that file. Summary:
  //   - CoolStuffInc: the data is real and rich (confirmed category IDs,
  //     confirmed live pricing) but permission is what's missing, not
  //     feasibility — no ToS statement on scraping and no affiliate/data-feed
  //     program turned up after three separate searches. See
  //     PENDING_PERMISSION_UNRESOLVED in pending-platforms.ts. Do not scrape
  //     this on the strength of the data alone.
  //   - Trading Card Planet: confirmed a real, large live catalogue (830
  //     products, Foil-NM/LP/MP/HP/DM condition tiers) at the Shopify-shaped
  //     /collections/riftbound-singles URL — but that's the same URL shape
  //     the ORIGINAL research already saw and explicitly rejected as
  //     non-Shopify ("despite the /collections/ URL shape"), i.e. they likely
  //     already found products.json doesn't actually work here. Their
  //     firsthand check outranks this session's indirect search evidence —
  //     not added.
  //   - Crystal Commerce: confirmed real platform + URL shape + one live price
  //     (see pending-platforms.ts). Its documented JSON API reads as a
  //     merchant-facing REST/CRUD API, not confirmed as a public anonymous
  //     read feed like Shopify's — needs a live check on one store before
  //     building a generic adapter on that assumption. Deliberately not built
  //     yet: a "platform adapter" abstraction with zero verified
  //     implementations behind it would be pure guesswork risking wrong
  //     prices on a real comparison site, not genuine progress.
  // See the session summary for the full account of what's blocked and why.

  // ---- Registry sweep (2026-09-09, scripts/sweep-registry.ts) — the US market's
  // stores had never been checked against the official Riftbound retailer
  // registry (api.riftbound.uvsgames.com/api/v2/game-stores/), only found by
  // ad-hoc web-search batches. 1,600 untracked registry domains probed, 13
  // cleared MIN_SINGLES_FOR_STORE (see lib/woocommerce.ts) with a proven USD
  // price. Six further registry hits resolved (via redirect) to a myshopify.com
  // domain already tracked under a different custom domain — correctly excluded
  // as the same store, not re-added. grognardgames.com (225 singles) was excluded
  // for serving a non-USD currency to a US shopper. Rejected non-Shopify stores
  // that clearly stock Riftbound, by platform: "other" 178, squarespace 78,
  // magento 57, wix 57, bigcommerce 11, crystal-commerce 5, ecwid 2 — see
  // scratch/sweep-registry.log for the full histogram.
  blackvaultgaming: {
    key: "blackvaultgaming",
    name: "Black Vault Gaming",
    base: "https://blackvaultgaming.com",
    collections: ["riftbound-league-of-legends-trading-card-game-singles", "riftbound-organized-play-promotional-cards"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // registry sweep 2026-09-09: 874 in-stock singles, cur=USD
  wolfdentcg: {
    key: "wolfdentcg",
    name: "Wolf Den Gaming",
    base: "https://wolfdentcg.com",
    collections: ["riftbound-singles", "riftbound-vendetta"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // registry sweep 2026-09-09: 618 in-stock singles, cur=USD
  gamecraftgamestore: {
    key: "gamecraftgamestore",
    name: "GameCraft",
    base: "https://gamecraftgamestore.com",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // registry sweep 2026-09-09: 434 in-stock singles, cur=USD
  gachaboba: {
    key: "gachaboba",
    name: "Gacha Boba",
    base: "https://gachaboba.com",
    collections: ["riftbound", "riftbound-single"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // registry sweep 2026-09-09: 393 in-stock singles, cur=USD
  atomilicollectables: {
    key: "atomilicollectables",
    name: "ATOMILI COLLECTABLES",
    base: "https://atomilicollectables.com",
    collections: ["riftbound", "riftbound-single"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // registry sweep 2026-09-09: 325 in-stock singles, cur=USD
  tothetable: {
    key: "tothetable",
    name: "To The Table Board Game Cafe",
    base: "https://tothetable.game",
    collections: ["riftbound-single", "riftbound-singles"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // registry sweep 2026-09-09: 226 in-stock singles, cur=USD
  nexustabletopgames: {
    key: "nexustabletopgames",
    name: "Nexus Tabletop Games",
    base: "https://nexustabletopgames.com",
    collections: ["riftbound-league-of-legends-trading-card-game-single", "riftbound-single"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // registry sweep 2026-09-09: 181 in-stock singles, cur=USD
  fabricatorsforge: {
    key: "fabricatorsforge",
    name: "Fabricator's Forge",
    base: "https://shop.fabricatorsforge.com",
    collections: ["riftbound-singles", "riftbound-events"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // registry sweep 2026-09-09: 159 in-stock singles, cur=USD
  mainephasehobbies: {
    key: "mainephasehobbies",
    name: "Maine Phase Hobbies & Games",
    base: "https://mainephasehobbies.com",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // registry sweep 2026-09-09: 140 in-stock singles, cur=USD
  lapinetabletopgaming: {
    key: "lapinetabletopgaming",
    name: "La Pine Tabletop Gaming",
    base: "https://lapinetabletopgaming.com",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // registry sweep 2026-09-09: 110 in-stock singles, cur=USD
  troveofcollectibles: {
    key: "troveofcollectibles",
    name: "Trove of Collectibles",
    base: "https://troveofcollectibles.com",
    collections: ["riftbound-league-of-legends", "riftbound-legends"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // registry sweep 2026-09-09: 108 in-stock singles, cur=USD
  zamliytcg: {
    key: "zamliytcg",
    name: "Zamliy TCG",
    base: "https://zamliytcg.com",
    collections: ["riftbound-singles", "riftbound"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // registry sweep 2026-09-09: 58 in-stock singles, cur=USD
  impactgamingcenter: {
    key: "impactgamingcenter",
    name: "Impact Gaming Center",
    base: "https://impactgamingcenter.gg",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // registry sweep 2026-09-09: 44 in-stock singles, cur=USD

  // ---- Registry sweep, 2026-09-23 (scripts/sweep-registry.ts --markets US) ----
  // 1,599 US registry domains re-swept two weeks after the first pass; six new
  // stores cleared MIN_SINGLES_FOR_STORE with a proven USD price, and five are
  // below. Each was then run through the importer's own resolveCardId() over
  // the checked-in catalogue snapshot, which has no alt-art, rune or VEN rows,
  // so these match rates are a floor. The misses read were sealed products,
  // playmats and alt-art printings, not unparseable titles:
  //   thewarpgate 400/459 (87%) · wulfgaming 142/158 (90%) · larrysgamestore
  //   95/101 (94%) · gatorscardden 87/127 · sweetsandgeeks 45/66
  // Rejected (until 2026-11-25, see the US sweep below): solacido.com. Its 250 "singles" are bare card names ("Abandon")
  // with no set or collector number and none in stock, so nothing would match.
  // A store with no published free-shipping threshold gets freeOverCents 0 (no
  // threshold) rather than an invented one; see the Quack Opens entry.
  thewarpgate: {
    key: "thewarpgate",
    name: "The Warp Gate",
    base: "https://thewarpgate.net",
    collections: ["riftbound-tcg"],
    shippingFlatCents: 250,
    freeOverCents: 0,
    shippingNote: "est. US$2.50 · shipping at checkout",
    country: "US",
  },
  gatorscardden: {
    key: "gatorscardden",
    name: "Gator's Card Den",
    base: "https://gatorscardden.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 150,
    // Their policy page says free over $200; the live site banner says $350+.
    // The higher figure, so Best Basket never promises a waiver they won't give.
    freeOverCents: 35000,
    shippingNote: "est. US$1.50 PWE · free over US$350",
    country: "US",
  },
  wulfgaming: {
    key: "wulfgaming",
    name: "Wulf Gaming",
    base: "https://wulfgaming.com",
    collections: ["riftbound"],
    shippingFlatCents: 250,
    // Published: "Free Shipping On All Single Orders Over $50".
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free singles orders over US$50",
    country: "US",
  },
  larrysgamestore: {
    key: "larrysgamestore",
    name: "Larry's Game Store",
    base: "https://larrysgamestore.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 250,
    freeOverCents: 0,
    shippingNote: "est. US$2.50 · shipping at checkout",
    country: "US",
  },
  sweetsandgeeks: {
    key: "sweetsandgeeks",
    name: "Sweets and Geeks",
    base: "https://sweetsandgeeks.com",
    collections: ["riftbound"],
    shippingFlatCents: 250,
    freeOverCents: 0,
    shippingNote: "est. US$2.50 · shipping at checkout",
    country: "US",
  },

  // ---- Added 2026-09-13, Radiance pre-order coverage pass ---------------------
  // These two were found ranking for "radiance preorder" queries that
  // /radiance-preorders wasn't answering (only punkouter/manyrealms/TCGplayer
  // were tracked). Both verified live and Shopify before adding: skyfoxgames
  // carries a dedicated `league-of-legends-rift-bound-pre-order` collection with
  // a real "Riftbound Radiance Booster Box (PREORDER)" + "Radiance Vault
  // (PRE-ORDER)" listing, and a 750-product `riftbound-singles` catalogue (627
  // with a real collector number) — nowhere near a thin directory entry.
  //
  // MOVED US -> CA 2026-09-23. Sky Fox is in Oshawa, Ontario; its storefront is
  // CAD-only (paymentSettings.currencyCode "CAD") and returns the SAME prices for
  // ?country=US and ?country=CA, so for ten days its CAD prices were published
  // in the US market as USD. Caught by the registry sweep's currency proof
  // ("wrong-currency", cur=CAD). Shipping stays an estimate — the policy page
  // publishes no rates.
  skyfoxgames: {
    key: "skyfoxgames",
    name: "Sky Fox Games",
    base: "https://www.skyfoxgames.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. C$2.00 · free over C$50",
    country: "CA",
    currency: "CAD",
  },

  // ---- Added 2026-10-16, store audit (registry sweep + research; DECISIONS.md,
  // "The store audit"). Each one's live feed was run through resolveCardId()
  // against the catalogue snapshot; the figure is in-stock singles, matched.
  // Postage is measured (shipping-rates.json); the flat figure is only the
  // labelled fallback.
  // Richmond; 803 in stock, 100% matched.
  dkscards: {
    key: "dkscards",
    name: "DK's Cards",
    base: "https://dkscards.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 500,
    freeOverCents: 0,
    shippingNote: "est. $5.00",
    country: "US",
  },
  // Grove City OH; 182 in stock, 93% matched.
  cardfathertcg: {
    key: "cardfathertcg",
    name: "Card Father TCG",
    base: "https://cardfathertcg.com",
    collections: ["riftbound-league-of-legends-trading-card-game-singles", "riftbound-vendetta"],
    shippingFlatCents: 500,
    freeOverCents: 0,
    shippingNote: "est. $5.00",
    country: "US",
  },
  // Idaho Falls; 161 in stock, 93% matched.
  gamegridif: {
    key: "gamegridif",
    name: "Game Grid Idaho Falls",
    base: "https://gamegridif.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 500,
    freeOverCents: 0,
    shippingNote: "est. $5.00",
    country: "US",
  },
  // Green Bay WI; 57 in stock, 95% matched.
  allaccesscardshop: {
    key: "allaccesscardshop",
    name: "All Access Card Shop",
    base: "https://allaccesscardshop.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 500,
    freeOverCents: 0,
    shippingNote: "est. $5.00",
    country: "US",
  },
  // 2026-11-18: found by TCG Singles DB's weekly store probe (Riftbound singles
  // collections at US Shopify stores Rift did not list), then measured and vetted by
  // scripts/store-candidates.ts from an Actions runner: domain over a year old,
  // contact details, USD, robots.txt allows the catalogue, and the importer's own
  // matcher places 96%+ of the collection on one card. Seven others were held
  // (empty collection, too few singles, or a domain under a year old), and
  // Columbus Card Shop stays out: the 2026-10-16 audit found its online store
  // not taking orders (tests/store-audit.test.ts).
  // 469 in stock, 99% matched.
  cardsnmo: {
    key: "cardsnmo",
    name: "Cards N MO",
    base: "https://cardsnmo.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 500,
    freeOverCents: 0,
    shippingNote: "est. $5.00",
    country: "US",
  },
  // 666 in stock, 98% matched.
  five6gaming: {
    key: "five6gaming",
    name: "FIVE6 Gaming",
    base: "https://www.five6gaming.com",
    collections: ["in-stock-riftbound-singles"],
    shippingFlatCents: 500,
    freeOverCents: 0,
    shippingNote: "est. $5.00",
    country: "US",
  },
  // 105 in stock, 96% matched.
  pcatoys: {
    key: "pcatoys",
    name: "PCA Designer Toys",
    base: "https://pcatoys.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 500,
    freeOverCents: 0,
    shippingNote: "est. $5.00",
    country: "US",
  },



  // Store audit, 2026-10-16, second batch (the rest of the registry sweep).
  // Gilroy CA; 711 in stock, 100% matched.
  thehubtcg: {
    key: "thehubtcg",
    name: "The Hub TCG",
    base: "https://thehubtcg.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 500,
    freeOverCents: 0,
    shippingNote: "est. $5.00",
    country: "US",
  },
  // Temecula CA; 703 in stock, 98% matched.
  tier1games: {
    key: "tier1games",
    name: "Tier 1 Games",
    base: "https://tier1games.com",
    collections: ["riftbound-league-of-legends-trading-card-game-all-products"],
    shippingFlatCents: 500,
    freeOverCents: 0,
    shippingNote: "est. $5.00",
    country: "US",
  },
  // Greensburg PA; 697 in stock, 99% matched.
  vaultgamestore: {
    key: "vaultgamestore",
    name: "The Vault Game Store",
    base: "https://vaultgamestore.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 500,
    freeOverCents: 0,
    shippingNote: "est. $5.00",
    country: "US",
  },
  // Kansas City; 280 in stock, 98% matched.
  spankyscardshop: {
    key: "spankyscardshop",
    name: "Spanky's Card Shop",
    base: "https://spankyscardshop.com",
    collections: ["riftbound-vendetta-singles"],
    shippingFlatCents: 500,
    freeOverCents: 0,
    shippingNote: "est. $5.00",
    country: "US",
  },
  // Somerset NJ; 70 in stock, all matched.
  quicktcg: {
    key: "quicktcg",
    name: "QuickTCG",
    base: "https://quicktcg.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 500,
    freeOverCents: 0,
    shippingNote: "est. $5.00",
    country: "US",
  },

  // ---- United Kingdom stores (country: "UK"; prices in GBP via ?country=GB; uses eBay UK) ----
  // Riftbound singles are still thin on UK Shopify shops — the biggest UK chains (Magic
  // Madhouse, Chaos Cards, Big Orbit, Element Games, Wayland) aren't Shopify so can't be
  // scraped — but these 10 carry real GBP singles. Collections auto-discover from each
  // store's sitemap; the handle below is a fallback. Shipping figures are GBP estimates.
  thistletavern: {
    key: "thistletavern",
    name: "Thistle Tavern",
    base: "https://thistletavern.com",
    collections: ["riftbound"],
    shippingFlatCents: 150,
    freeOverCents: 2500,
    shippingNote: "est. £1.50 · free over £25",
    country: "UK",
    // Radiance Booster Box/Case and Vault: "In-store purchase only" on the page,
    // available=true in products.json and InStock in schema.org (2026-10-15).
    purchaseLockPages: true,
  },
  cardgoblin: {
    key: "cardgoblin",
    name: "Card Goblin",
    base: "https://www.cardgoblin.shop",
    collections: ["riftbound-league-of-legends-tcg-singles"],
    shippingFlatCents: 100,
    freeOverCents: 2000,
    shippingNote: "est. £1.00 · free over £20",
    country: "UK",
  },
  axionnow: {
    key: "axionnow",
    name: "Axion Now",
    base: "https://www.axionnow.com",
    collections: ["riftbound-all-singles"],
    shippingFlatCents: 110,
    freeOverCents: 2500,
    shippingNote: "est. £1.10 · free over £25",
    country: "UK",
  },
  spellboundgames: {
    key: "spellboundgames",
    name: "Spellbound Games",
    base: "https://spellboundgames.co.uk",
    collections: ["riftbound"],
    shippingFlatCents: 145,
    freeOverCents: 2000,
    shippingNote: "est. £1.45 · free over £20",
    country: "UK",
  },
  totalcards: {
    key: "totalcards",
    name: "Total Cards",
    base: "https://totalcards.net",
    collections: ["riftbound-league-of-legends-tcg"],
    shippingFlatCents: 145,
    freeOverCents: 2000,
    shippingNote: "est. £1.45 · free over £20",
    country: "UK",
  },
  boardsandswords: {
    key: "boardsandswords",
    name: "Boards & Swords",
    base: "https://boardsandswords.co.uk",
    collections: ["riftbound-tcg"],
    shippingFlatCents: 150,
    freeOverCents: 3000,
    shippingNote: "est. £1.50 · free over £30",
    country: "UK",
  },
  forbiddenplanet: {
    key: "forbiddenplanet",
    name: "Forbidden Planet",
    base: "https://shop.forbiddenplanet.co.uk",
    collections: ["riftbound-single"],
    shippingFlatCents: 195,
    freeOverCents: 2000,
    shippingNote: "est. £1.95 · free over £20",
    country: "UK",
  },
  monstercardcorner: {
    key: "monstercardcorner",
    name: "Monster Card Corner",
    base: "https://monstercardcorner.co.uk",
    // 2026-10-16 store audit: its singles moved out of the general collection
    // (now sealed only) into per-set ones. Radiance singles are listed ahead of
    // release; Origins is sold out today.
    collections: ["riftbound-origins-singles", "riftbound-radiance-singles"],
    shippingFlatCents: 120,
    freeOverCents: 2000,
    shippingNote: "est. £1.20 · free over £20",
    country: "UK",
  },

  // ---- More United Kingdom stores (round 2, 2026-08-13) -----------------------
  // Sourced from the OFFICIAL Riftbound Gaming Network store registry (the API
  // behind locator.riftbound.uvsgames.com — game_id=3), swept across 13 UK
  // population centres, then filtered to stores that pass the importer's own
  // pipeline. Unlike the CA batch, every store below was fetched DIRECTLY from
  // this session (third-party egress worked), so these are OBSERVED values, not
  // best-known guesses:
  //   * robots.txt allows /collections/*/products.json
  //   * the Shopify sitemap exposes a live Riftbound collection
  //   * the feed returns real in-stock GBP singles (count at probe time below)
  //   * CURRENCY PROVEN, not assumed: products.json carries no currency, so a
  //     store whose Shopify Markets doesn't cover GB would silently return its
  //     default currency for the importer to mislabel as GBP. Each store's
  //     product page was re-fetched under the same ?country=GB and its JSON-LD
  //     priceCurrency / og:price:currency / Shopify.currency read back — all GBP,
  //     with the page price matching the feed price. This caught nothing bad in
  //     the UK, but it is why the four USD-default-looking stores here (Mox in
  //     the Hole among them) are safe: their US-market homepage render says USD
  //     while the GB market genuinely serves GBP.
  // Re-verify any time with `npx tsx scripts/probe-uk-stores.ts`.
  //
  // SHIPPING: the flat/free-over figures are UNVERIFIED PLACEHOLDER estimates
  // (£1.50 · free over £30) — deliberately uniform so nobody mistakes them for
  // researched per-store rates. Nine of the thirteen have a real Shopify
  // shipping-policy page and are in STORES_WITH_POLICY below, so the UI links
  // shoppers to the store's own current rate instead of showing a guess. Free-text
  // policies can't be parsed into a number reliably, so none is fabricated here.
  yardsgames: {
    key: "yardsgames",
    name: "Yard's Games",
    base: "https://yardsgames.com",
    collections: ["riftbound"], // probe: 1024 in-stock singles, e.g. "Horns of the Dragon [VEN - 118/166]"
    shippingFlatCents: 150,
    freeOverCents: 3000,
    shippingNote: "est. £1.50 · free over £30",
    country: "UK",
  },
  redsun: {
    key: "redsun",
    name: "Red Sun Collectables",
    base: "https://redsuncollectables.com",
    collections: ["riftbound-singles"], // probe: 950 in stock
    shippingFlatCents: 150,
    freeOverCents: 3000,
    shippingNote: "est. £1.50 · free over £30",
    country: "UK",
  },
  evolutiontcg: {
    key: "evolutiontcg",
    name: "Evolution Trading Cards",
    base: "https://evolutiontradingcards.co.uk",
    collections: ["riftbound-single"], // probe: 687 in stock, e.g. "Grim Resolve - Unleashed (Common)"
    shippingFlatCents: 150,
    freeOverCents: 3000,
    shippingNote: "est. £1.50 · free over £30",
    country: "UK",
  },
  // Dice Saloon runs its singles catalogue on a SEPARATE domain from its main
  // storefront (dicesaloon.com) — the singles site is the one with the feed.
  dicesaloon: {
    key: "dicesaloon",
    name: "Dice Saloon",
    base: "https://dicesaloonsingles.co.uk",
    collections: ["riftbound-singles"], // probe: 653 in stock, e.g. "Lightning Rush (156)"
    shippingFlatCents: 150,
    freeOverCents: 3000,
    shippingNote: "est. £1.50 · free over £30",
    country: "UK",
  },
  impactleague: {
    key: "impactleague",
    name: "Impact League TCG",
    base: "https://impactleaguetcg.co.uk",
    collections: ["riftbound-singles"], // probe: 448 in stock
    shippingFlatCents: 150,
    freeOverCents: 3000,
    shippingNote: "est. £1.50 · free over £30",
    country: "UK",
  },
  bulwarkgames: {
    key: "bulwarkgames",
    name: "Bulwark Games",
    base: "https://bulwarkgames.co.uk",
    collections: ["riftbound-singles"], // probe: 424 in stock, e.g. "Wages Of Pain (70)"
    shippingFlatCents: 150,
    freeOverCents: 3000,
    shippingNote: "est. £1.50 · free over £30",
    country: "UK",
  },
  unioncounty: {
    key: "unioncounty",
    name: "Union County Games",
    base: "https://unioncountygames.co.uk",
    collections: ["riftbound-singles"], // probe: 413 in stock, e.g. "The Candlelit Sanctum (291)"
    shippingFlatCents: 150,
    freeOverCents: 3000,
    shippingNote: "est. £1.50 · free over £30",
    country: "UK",
  },
  livingrealms: {
    key: "livingrealms",
    name: "Living Realms",
    base: "https://livingrealms.co.uk",
    collections: ["riftbound-league-of-legends-tcg-singles"], // probe: 235 in stock
    shippingFlatCents: 150,
    freeOverCents: 3000,
    shippingNote: "est. £1.50 · free over £30",
    country: "UK",
  },
  moxinthehole: {
    key: "moxinthehole",
    name: "Mox in the Hole",
    base: "https://moxinthehole.co.uk",
    collections: ["riftbound-singles-all"], // probe: 71 in stock (GBP confirmed under ?country=GB)
    shippingFlatCents: 150,
    freeOverCents: 3000,
    shippingNote: "est. £1.50 · free over £30",
    country: "UK",
  },
  // The two below stock Riftbound ORGANIZED-PLAY PROMO singles rather than a
  // general singles range — a small catalogue, but real cards at real GBP prices
  // (e.g. Knightly's "Jinx - Loose Cannon (251)" at £62.57), and promos are
  // exactly where a comparison site earns its keep. 7th City's 46 promo cards
  // were all out of stock at probe time, so it yields nothing until they restock
  // — tracked, never fabricated, same as the SG stores below.
  seventhcity: {
    key: "seventhcity",
    name: "7th City Collectables",
    base: "https://7thcitycollectables.com",
    // 2026-10-16 store audit: promos are split across three collections now
    // (47 products, 10 in stock, all matched).
    collections: ["riftbound-promotional-cards", "riftbound-judge-promotional-cards", "riftbound-organized-play-promotional-cards"],
    shippingFlatCents: 150,
    freeOverCents: 3000,
    shippingNote: "est. £1.50 · free over £30",
    country: "UK",
  },
  // ---- Added 2026-09-13, Radiance pre-order coverage pass ---------------------
  // Verified live and Shopify: a dedicated `riftbound-radiance-set-5` collection
  // with real "Radiance Set 5 Booster Box Pre-Order" (£119.95) and "Radiance Set
  // 5 Vault Bundle Pre-Order" (£34.95) listings, plus 514 products in
  // `riftbound-singles` — real per-card titles (e.g. "OGN-116 - Thousand-Tailed
  // Watcher - Rare"), not a sealed-only storefront.
  tierzerogames: {
    key: "tierzerogames",
    name: "Tier Zero Games",
    base: "https://tierzerogames.com",
    // 2026-10-16 store audit: `riftbound-singles` returns no products now; the
    // singles are in `riftbound-single` (207 products, 94% matched).
    collections: ["riftbound-single", "riftbound-singles"],
    shippingFlatCents: 150,
    freeOverCents: 2500,
    shippingNote: "est. £1.50 · free over £25",
    country: "UK",
  },

  // ---- Added 2026-10-16, store audit (registry sweep + research; DECISIONS.md,
  // "The store audit"). Each one's live feed was run through resolveCardId()
  // against the catalogue snapshot; the figure is in-stock singles, matched.
  // Postage is measured (shipping-rates.json); the flat figure is only the
  // labelled fallback.
  // Hull; 1,418 in stock, 99% matched.
  archerongames: {
    key: "archerongames",
    name: "Archeron Games",
    base: "https://archerongames.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 250,
    freeOverCents: 0,
    shippingNote: "est. £2.50",
    country: "UK",
  },
  // 530 in stock, 97% matched.
  etoysworld: {
    key: "etoysworld",
    name: "eTOYSWORLD",
    base: "https://www.etoysworld.co.uk",
    collections: ["riftbound-singles", "riftbound-promotional-cards"],
    shippingFlatCents: 250,
    freeOverCents: 0,
    shippingNote: "est. £2.50",
    country: "UK",
  },
  // Bath; 106 in stock, all matched.
  thetcggroup: {
    key: "thetcggroup",
    name: "The TCG Group",
    base: "https://thetcggroup.co.uk",
    collections: ["riftbound-single", "unleashed-riftbound"],
    shippingFlatCents: 250,
    freeOverCents: 0,
    shippingNote: "est. £2.50",
    country: "UK",
  },
  // Suggested through the suggest-a-store form (2026-10-30). Not Shopify or Woo:
  // a custom Firebase shop, read by lib/cardhive.ts. Its checkout's own rules
  // (in its page bundle): Royal Mail Tracked 48 large letter £2.90 for up to
  // 10 singles, UK addresses only. Not cart-probed (the probe is Shopify-only).
  thecardhive: {
    key: "thecardhive",
    name: "The Card Hive",
    base: "https://thecardhive.co.uk",
    collections: [],
    platform: "cardhive",
    shippingFlatCents: 290,
    freeOverCents: 0,
    shippingNote: "est. £2.90 (Royal Mail Tracked 48)",
    country: "UK",
  },

  // ---- UK leads checked and NOT added ----------------------------------------
  // Registry sweep (2026-09-09): 159 untracked UK registry domains probed —
  // ZERO cleared MIN_SINGLES_FOR_STORE. UK Riftbound retail is genuinely thin
  // outside this hand-built list, not under-searched; the biggest UK chains
  // (Magic Madhouse, Chaos Cards, Wayland, Element Games) remain non-Shopify.
  // Rejected non-Shopify stores that mention Riftbound, by platform: "other" 17,
  // wix 14, squarespace 6 — see scratch/sweep-registry.json for every verdict.
  //
  // All probed live this session; each is a real UK store, none is a bad lead —
  // they simply fail the "does the importer get real singles out of it?" test.
  // Re-check when they restock; this list is here so nobody re-researches them.
  //   - magicmadhouse.co.uk, chaoscards.co.uk, bigorbitcards.co.uk,
  //     elementgames.co.uk, waylandgames.co.uk — the biggest UK Riftbound
  //     stockists by far, but NOT Shopify (no sitemap/products.json), so there
  //     is nothing to scrape. Unchanged from the original UK research.
  //   - Bristol Independent Gaming, Dice and Dumplings, Hull Pops, The Dice Cup,
  //     Offworld Outpost — live Riftbound collections, but the in-stock rows are
  //     EVENT TICKETS ("Riftbound Nexus Night", "Summoner Skirmish"), not cards.
  //     resolveCardId drops those, so they'd add a store with zero priced cards.
  //   - Ultimate TCG, Retro Gamer Bros, Pixel and Block, Collecteebles, Redcaps,
  //     Onyx Dawn, Incom Gaming, TokyoToys, Chester Le Geek, Entoyment, JustPlay,
  //     Sarahs Shinies, Bad Wolf Gaming, Hex Labs, The Ludoquist, Snaps Games,
  //     TridentCards, Elemental Cards — sealed-only Riftbound ranges at probe
  //     time (boxes/decks, no singles collection). Sealed is imported separately
  //     and these add no singles coverage, so they're left out rather than
  //     padding the store count.

  // ---- Singapore stores (country: "SG"; prices in SGD; uses eBay SG) ------------
  // Verified real Singapore LGS/online shops with live Riftbound singles on Shopify
  // (legitimacy over quantity — a Riftbound distribution partner among them).
  // Collections auto-discover from each store's sitemap; the handle is a fallback.
  // Shipping figures are SGD estimates.
  hideoutsg: {
    key: "hideoutsg",
    name: "Hideout",
    base: "https://hideoutcg.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 200,
    freeOverCents: 8000,
    shippingNote: "est. S$2.00 · free over S$80",
    country: "SG",
  },
  actionpoint: {
    key: "actionpoint",
    name: "Action Point Games",
    base: "https://actionpoint.sg",
    collections: ["riftbound"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. S$2.00 · free over S$50",
    country: "SG",
  },
  // ---- More Singapore stores (round 4, user-supplied) -------------------------
  // 4elements has a confirmed live Riftbound collection; the others are verified
  // real SG stores. Shopify stores auto-discover their singles collection; the
  // brick-and-mortar ones are directory-only until they launch a scrapeable store.
  fourelements: {
    key: "fourelements",
    name: "4elements",
    base: "https://www.4elements.sg",
    collections: ["riftbound-tcg-unleashed"],
    shippingFlatCents: 250,
    freeOverCents: 6000,
    shippingNote: "est. S$2.50 · free over S$60",
    country: "SG",
  },
  brints: {
    key: "brints",
    name: "Brints Collectibles",
    base: "https://brintsco.com",
    collections: [],
    shippingFlatCents: 250,
    freeOverCents: 6000,
    shippingNote: "est. S$2.50 · free over S$60",
    country: "SG",
  },
  // ---- More Singapore stores (round 5, 2026-08-13) ----------------------------
  // SG was the thinnest market on the site (only ~10 of the 22 tracked stores
  // returned anything, and just five carried real singles). This round swept the
  // OFFICIAL Riftbound Gaming Network registry — all 113 retailers listed within
  // 60 miles of Singapore — three ways, because most SG shops trade through
  // Instagram/Carousell rather than a website:
  //   1. the `website` field, 2. the domain of the store's contact EMAIL (which
  //   surfaced Team Card Game), and 3. name-derived domain guesses for the
  //   social-only ones (which is the ONLY way The TCG Alchemists — now the
  //   largest SG catalogue on the site at 3,676 in-stock singles — was found).
  // Every store below was fetched directly and passes the same bar as the UK
  // batch above: robots.txt allows the feed, the sitemap exposes a live Riftbound
  // collection, and the CURRENCY IS PROVEN SGD (product page re-fetched under
  // ?country=SG; JSON-LD priceCurrency, og:price:currency and Shopify.currency
  // all SGD, page price matching the feed price). That check mattered here: five
  // of these render a USD homepage to a US visitor and would otherwise have
  // looked like non-SG stores, while their SG market genuinely prices in SGD.
  // Re-verify with `npx tsx scripts/probe-sg-stores.ts`.
  //
  // SHIPPING figures are the same UNVERIFIED PLACEHOLDER estimates used by the
  // rest of the SG list (S$2.50 · free over S$60); only TEFUDA has a real
  // shipping-policy page (see STORES_WITH_POLICY).
  tcgalchemists: {
    key: "tcgalchemists",
    name: "The TCG Alchemists",
    base: "https://thetcgalchemists.com",
    // probe: 3,676 in-stock singles across four set collections, e.g.
    // "OGN-012/298 Noxus Hopeful" @ S$0.50 — the deepest SG catalogue found.
    collections: ["riftbound-set-1"],
    shippingFlatCents: 250,
    freeOverCents: 6000,
    shippingNote: "est. S$2.50 · free over S$60",
    country: "SG",
  },
  // Re-verified 2026-08-14: live SGD Shopify store, riftbound-singles and
  // riftbound-origins collections both real and populated. Free-shipping
  // threshold corrected to a confirmed value — the site's own banner reads
  // "Free Shipping within Singapore on Orders $80 & Up!" — not the S$60
  // estimate this entry launched with.
  goattcg: {
    key: "goattcg",
    name: "GOAT TCG",
    base: "https://www.goattcg.com",
    collections: ["riftbound-origins"], // probe: 1,332 in stock (English + Chinese printings)
    shippingFlatCents: 250,
    freeOverCents: 8000, // confirmed: site banner reads "Free Shipping within Singapore on Orders $80 & Up!"
    shippingNote: "est. S$2.50 · free over S$80",
    country: "SG",
  },
  teamcardgame: {
    key: "teamcardgame",
    name: "Team Card Game",
    base: "https://teamcardgame.com",
    collections: ["riftbound-origin-singles-ogn"], // probe: 1,240 in stock
    shippingFlatCents: 250,
    freeOverCents: 6000,
    shippingNote: "est. S$2.50 · free over S$60",
    country: "SG",
  },
  // Trades under its myshopify.com domain — that IS the live storefront (there is
  // no custom domain in front of it), not a staging URL. Same situation the
  // Australian "plenty-of-games-au.myshopify.com" entry has had since launch.
  tcgclubhouse: {
    key: "tcgclubhouse",
    name: "TCG Club House",
    base: "https://tcgclubhouse.myshopify.com",
    collections: ["riftbound-set-1-origins-ogn"], // probe: 888 in stock across all four sets
    shippingFlatCents: 250,
    freeOverCents: 6000,
    shippingNote: "est. S$2.50 · free over S$60",
    country: "SG",
  },
  apextcg: {
    key: "apextcg",
    name: "Apex Player's Guild",
    base: "https://apgtcg.com",
    collections: ["riftbound-singles"], // probe: 435 in stock, e.g. "OGN-181 Pack of Wonders U"
    shippingFlatCents: 250,
    freeOverCents: 6000,
    shippingNote: "est. S$2.50 · free over S$60",
    country: "SG",
  },
  tefuda: {
    key: "tefuda",
    name: "TEFUDA",
    base: "https://tefudagames.com",
    collections: ["riftbound-unleashed-singles"], // probe: 372 in stock
    shippingFlatCents: 250,
    freeOverCents: 6000,
    shippingNote: "est. S$2.50 · free over S$60",
    country: "SG",
  },
  // Real SGD Shopify store with a LIVE Riftbound collection that is currently
  // empty or fully sold out — 1,318 Riftbound products cataloged, every one out
  // of stock at probe time — so it prices nothing today and populates the
  // moment it restocks (tracked, never fabricated).
  // ---- Added 2026-10-16, store audit (registry sweep + research; DECISIONS.md,
  // "The store audit"). Each one's live feed was run through resolveCardId()
  // against the catalogue snapshot; the figure is in-stock singles, matched.
  // Postage is measured (shipping-rates.json); the flat figure is only the
  // labelled fallback.
  // 861 in stock, 100% matched; its Chinese-language collection is not read.
  onecollectiblestcg: {
    key: "onecollectiblestcg",
    name: "1Collectibles",
    base: "https://1collectiblestcg.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 300,
    freeOverCents: 0,
    shippingNote: "est. S$3.00",
    country: "SG",
  },

  // Store audit, 2026-10-16, second batch (the rest of the registry sweep).
  // 749 in stock, 98% matched. Back under its old key.
  manapro: {
    key: "manapro",
    name: "Mana Premium",
    base: "https://sg-manapro.com",
    collections: ["riftbound-league-of-legends-trading-card-game"],
    shippingFlatCents: 300,
    freeOverCents: 0,
    shippingNote: "est. S$3.00",
    country: "SG",
  },
  // 690 in stock, 99% matched. Back under its old key.
  sccollection: {
    key: "sccollection",
    name: "SC Collection",
    base: "https://sc-collection.sg",
    collections: ["riftbound-singles"],
    shippingFlatCents: 300,
    freeOverCents: 0,
    shippingNote: "est. S$3.00",
    country: "SG",
  },

  // ---- Big-store gap research 2026-11-04 (scripts/sweep-registry.ts on a runner;
  // DECISIONS.md "Big-store gap: one Singapore store") ----
  capybaracards: {
    key: "capybaracards",
    name: "Capybara Cards",
    base: "https://capybaracards.com",
    collections: ["ogn-riftbound-origins-singles", "sfd-riftbound-spiritforged-singles", "unl-riftbound-unleashed-singles"],
    shippingFlatCents: 250,
    freeOverCents: 6000,
    shippingNote: "est. S$2.50 · free over S$60",
    country: "SG",
  }, // sweep 2026-11-04: 294 in-stock singles, cur=SGD

  // ---- BigCommerce (lib/storefront-html.ts), 2026-11-04 ----------------------
  // Grand J Games, Melbourne: the first store read from its category pages
  // rather than a feed. Probed from a runner the same day: 1,200 Riftbound
  // products in the first 12 pages of its singles category (721 in stock, 719
  // singles, prices stated in AUD: "1.75$ AUD"), titled "|PG01|[OGS-003/024](C)
  // Incinerate". Its sealed category (32 products, sleeves included) is read by
  // the sealed importer through `sealedCollections`. Postage not measured.
  grandjgames: {
    key: "grandjgames",
    name: "Grand J Games",
    base: "https://grandjgames.com",
    collections: ["/tcgs/riftbound/riftbound-singles/"],
    sealedCollections: ["/tcgs/riftbound/riftbound-sealed/"],
    shippingFlatCents: 995,
    freeOverCents: 0,
    shippingNote: "est. A$9.95",
    country: "AU",
    platform: "bigcommerce",
  },
  // Forge and Fire Gaming, Maryland Heights MO (2462 Schuetz Rd; on the official
  // Flesh and Blood store locator; 1,355 TCGplayer sales over two years). Its
  // staff asked to be listed on Reddit (2026-11-20). BigCommerce, read in the
  // browser 2026-11-20 with this file's parser: /riftbound-1/ holds all 23 of its
  // Riftbound sealed products (boxes, champion decks, vault bundles, playmats),
  // every price in US$. Sealed only: it lists no Riftbound singles. Ships to the
  // 48 contiguous states only. Postage measured 2026-11-20 from its own checkout
  // (BigCommerce storefront API, carts of US$14.95 and US$474.85, New York, San
  // Francisco, Dallas, Chicago): "Flat Rate" US$6 every time, tracked (UPS/USPS).
  forgeandfire: {
    key: "forgeandfire",
    name: "Forge and Fire Gaming",
    base: "https://forgeandfiregaming.com",
    collections: [],
    sealedCollections: ["/riftbound-1/"],
    shippingFlatCents: 600,
    freeOverCents: 0,
    shippingNote: "$6.00 flat",
    country: "US",
    platform: "bigcommerce",
  },

  // ---- SG leads checked and NOT added ----------------------------------------
  //   - cardscentral.com, duellerspoint.com, cardconnectsg.com, metagamestcg.com
  //     — real SG shops openly selling Riftbound SINGLES, but none is Shopify
  //     (no products.json), so there is nothing for the importer to read. These
  //     are the single biggest remaining SG opportunity and need platform
  //     support, not a retailers.ts entry — deliberately NOT guessed at.
  //   - Grey Ogre, Sentinel Games, Paint & Play, Level Up Games (blitzandpeaces),
  //     1Collectibles' main domain, Cardboard Collectible — Shopify SG stores
  //     whose only Riftbound stock is SEALED, filed outside any Riftbound-named
  //     collection. Checked with a /search/suggest.json + /collections.json pass
  //     (the same trick that caught Toy Snowman's mis-handled collection in CA),
  //     so this is "no singles", not "not looked for".
  //   - ~60 further name-derived domain guesses for the social-only registry
  //     stores (Card Affinity, Hotspot TCG, TCG Junction, Dorans Cards, Genie
  //     TCG, Edition Vault, …) resolved to no Shopify store, or to one with no
  //     Riftbound at all. The SG registry is now swept; the market's remaining
  //     depth is on Carousell/Shopee and non-Shopify platforms.

  // ---- Canada stores (country: "CA"; prices in CAD via ?country=CA) ------------
  // New market, added 2026-07-29. Canada is a genuinely deep Riftbound market —
  // every store below is a confirmed Canadian business (physical address or an
  // explicit "Canadian owned and operated"/.ca identity) with a confirmed live
  // Riftbound collection, verified via web search. NOTE this session could not
  // fetch these sites directly (sandbox egress policy blocks third-party
  // domains), so the handles below are best-known values, not directly-observed
  // ones — re-verify with `npx tsx scripts/probe-ca-stores.ts` before trusting
  // them. As everywhere else, the handle is only a FALLBACK: the importer's
  // sitemap auto-discovery finds the real live collections at scrape time.
  //
  // Shipping figures are UNVERIFIED PLACEHOLDER estimates (C$2.99 · free over
  // C$75) EXCEPT where a real published threshold was confirmed — Face to Face
  // (free over C$200) and Hobbiesville (free over C$175). None of these are in
  // STORES_WITH_POLICY below; add them there once someone confirms a real
  // /policies/shipping-policy page. Never present these as published rates.
  facetoface: {
    key: "facetoface",
    name: "Face to Face Games",
    base: "https://facetofacegames.com",
    collections: ["riftbound-singles", "riftbound"],
    shippingFlatCents: 299,
    freeOverCents: 20000, // confirmed: free shipping over C$200
    shippingNote: "est. C$2.99 · free over C$200",
    country: "CA",
  },
  games401: {
    key: "games401",
    name: "401 Games",
    base: "https://store.401games.ca",
    collections: ["riftbound-league-of-legends-singles", "all-riftbound-league-of-legends-tcg"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  gtgames: {
    key: "gtgames",
    name: "GT Games",
    base: "https://gtgames.ca",
    collections: ["riftbound-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  invasioninc: {
    key: "invasioninc",
    name: "Invasion Inc",
    base: "https://invasioncnc.ca",
    collections: ["riftbound-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  enterthebattlefield: {
    key: "enterthebattlefield",
    name: "Enter the Battlefield",
    base: "https://enterthebattlefield.ca",
    collections: ["riftbound-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  // KNOWN ISSUE (first live import, 2026-07-30): returns a real, large catalogue —
  // 964 products — but matched ZERO of them. So the collection handle is right and
  // the feed reads fine; something about their product TITLES doesn't resolve
  // through resolveCardId. Left enabled (it costs one store's scrape and yields no
  // wrong prices — unmatched listings are simply dropped, never guessed), and the
  // new per-store unmatched-sample warning in price-import.ts will print example
  // titles on the next run so the parsing gap can be identified and fixed.
  bentogaming: {
    key: "bentogaming",
    name: "Bento Gaming",
    base: "https://bentogaming.com",
    collections: ["riftbound-league-of-legends-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  jacksonqueen: {
    key: "jacksonqueen",
    name: "Jack's On Queen",
    base: "https://jacksonqueen.ca",
    collections: ["riftbound"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  bananagames: {
    key: "bananagames",
    name: "Banana Games & Hobby",
    base: "https://bananagames.ca",
    collections: ["riftbound-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  alwaysgames: {
    key: "alwaysgames",
    name: "Always Games",
    base: "https://alwaysgames.ca",
    collections: ["riftbound-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  derpycards: {
    key: "derpycards",
    name: "Derpy Cards",
    base: "https://derpycards.ca",
    collections: ["riftbound-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  // Previously tracked under this same key, then dropped from RETAILERS at some
  // point before this file's current history begins (see the stale-reference
  // note on STORES_WITH_POLICY below, which is what flagged that this key used
  // to exist). Re-verified independently TWICE since: fresh 2026-09-05 (real
  // CAD Shopify store, live riftbound-tcg-singles-all collection with real
  // in-stock collector-numbered singles) and again by scripts/sweep-registry.ts
  // on 2026-09-09 (1,070 in-stock CAD singles, proven currency, a second
  // collection handle). Whatever caused the original removal clearly no longer
  // holds; re-verify with scripts/sweep-registry.ts --only kanzengames.com
  // before trusting old assumptions about this store.
  kanzengames: {
    key: "kanzengames",
    name: "KanZenGames Sports & Collectibles",
    base: "https://kanzengames.com",
    collections: ["riftbound-tcg-singles-all", "riftbound-tcg-origins"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  // The four stores below were REJECTED from the 2026-07 US batch specifically
  // because they're Canadian (see the researched-and-rejected list in the US
  // section above) — they were never bad leads, just filed under the wrong
  // market. This is exactly what that list was for.
  empiretradings: {
    key: "empiretradings",
    name: "Empire Trading",
    base: "https://www.empiretradings.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  // Montreal, QC. CRITICAL: their Riftbound singles collection handle is
  // "magic-the-gathering-singles-copy" — a merchant copy-paste artifact, with the
  // page TITLED "Riftbound - League of Legends - TCG Singles". The handle contains
  // no "riftbound" string, so discoverRiftboundCollections() (which requires
  // /riftbound/i on the handle) will NEVER find it. The explicit handle below is
  // load-bearing, not a fallback — without it this store silently yields zero.
  toysnowman: {
    key: "toysnowman",
    name: "Toy Snowman",
    base: "https://toysnowman.com",
    collections: ["magic-the-gathering-singles-copy"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  espercards: {
    key: "espercards",
    name: "Esper Cards & Games",
    base: "https://shop.espercardsandgames.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  // Riftbound was only found at /pages/riftbound-singles (a Shopify PAGE, not a
  // collection, so products.json can't read that URL) — but sitemap auto-discovery
  // DOES find a real collection behind it: the first live import priced 143 of 143
  // products, zero unmatched. `collections: []` is correct and needs no handle.
  redriotgames: {
    key: "redriotgames",
    name: "Red Riot Games",
    base: "https://redriotgames.ca",
    collections: [],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  // Same /pages/riftbound situation as Red Riot, and likewise fine via
  // auto-discovery — first live import priced 315 of 322 products.
  levelupgames: {
    key: "levelupgames",
    name: "Level Up Games",
    base: "https://levelupgames.ca",
    collections: [],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  // ---- Added 2026-09-10 from the /stores/suggest queue -------------------------
  // Three of four reader-suggested Canadian stores. UNLIKE the CA block above,
  // these WERE fetched directly (this session had live egress), so every figure
  // here is observed rather than best-known: the collection handles below were
  // read from each store's own paginated /collections.json, the product counts
  // from /collections/<handle>/products.json?country=CA, and each path was run
  // through lib/scrape-http.ts's own robotsAllows() rather than a human reading
  // of robots.txt — cardbrawlers' file carries a `Disallow: /`, but only inside
  // its `User-agent: Nutch` group, which a naive grep reads as a sitewide block.
  //
  // The fourth suggestion, imaginaire.com, is NOT here: it sits behind Cloudflare
  // and answers 403 to every request including a browser UA, so the importer
  // would fetch nothing and the store would get a /stores/tracked page that never
  // shows a price — the exact trap lib/pending-platforms.ts's header describes.
  altf4: {
    key: "altf4",
    name: "Alt F4",
    // Confirmed Canadian business: 103-7715 Avenue Papineau, Montréal, Québec.
    base: "https://altf4online.com",
    // Observed: 911 singles, 28 sealed.
    collections: ["riftbound-singles", "riftbound-sealed"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    // Real /policies/shipping-policy page (in STORES_WITH_POLICY), but it names
    // no threshold, so the numbers above stay the market placeholder.
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  cardbrawlers: {
    key: "cardbrawlers",
    name: "Card Brawlers",
    // CAD-default storefront publishing Canadian free-shipping thresholds. No
    // physical address is published anywhere on the site — flagged here rather
    // than guessed, same as the Knight and Day entry above.
    base: "https://cardbrawlers.com",
    // Observed: 1,982 singles in the main collection (the per-set collections —
    // Origins 554, Spiritforged 427, Unleashed 434, Vendetta 343 — are subsets of
    // it), plus 222 organized-play/promo printings that sit OUTSIDE it.
    collections: ["league-of-legends-riftbound-tcg-singles", "riftbound-tcg-organized-play-promotional-cards"],
    shippingFlatCents: 299,
    // CONFIRMED, not a placeholder: "Free standard shipping for singles over 50$"
    // published in the storefront's own header. This is the singles threshold,
    // which is what this field means (sealed is free over C$165 — a different
    // number this file has nowhere to put, and not what a card shopper hits).
    freeOverCents: 5000,
    shippingNote: "free over C$50 (singles)",
    country: "CA",
  },
  hobbyexpert: {
    key: "hobbyexpert",
    name: "Boutique Hobby Expert",
    // Confirmed Canadian business: 8500 boul. Henri-Bourassa, Quebec City, QC.
    base: "https://hobbyexpert.ca",
    // NOT "riftbound-singles" — that collection exists on this store and is EMPTY
    // (0 products), so the obvious handle is the one wrong answer here. The real
    // stock is split across three: Origins 401, Spiritforged 313 (whose handle is
    // still the copy-of-Origins slug it was created from), promos 272.
    collections: ["riftbound-origins", "riftbound-origins-copy", "riftbound-promo-cards"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    // Deliberately NOT in STORES_WITH_POLICY: /policies/shipping-policy returns
    // 200 but its body is empty, so linking there would send a shopper to a blank
    // page instead of a rate.
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  // ---- Canadian stores that ALSO serve the US market --------------------------
  // Danireon (Ottawa, ON) and Hobbiesville (Toronto + Ottawa, ON) are Canadian
  // businesses that were already tracked as US stores — they run Shopify Markets
  // and genuinely ship to and price in USD for US buyers, so those US entries are
  // real and are deliberately KEPT (removing them would drop live US price data
  // for stores that do serve US shoppers). These CA-market twins scrape the SAME
  // domain with ?country=CA to get the real CAD price for Canadian shoppers.
  //
  // Two entries for one brand is an established pattern here — cf.
  // pokebox/pokeboxusa — the difference is those are separate per-country
  // domains while these are one domain served by Shopify Markets.
  // Distinct retailer keys keep their RetailerPrice rows from colliding on
  // @@unique([cardId, retailer, condition, isFoil]).
  danireonca: {
    key: "danireonca",
    name: "Danireon Cards & Games",
    base: "https://www.danireon.com",
    collections: ["riftbound-tcg-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  },
  hobbiesvilleca: {
    key: "hobbiesvilleca",
    name: "Hobbiesville",
    base: "https://hobbiesville.com",
    collections: ["riftbound-singles-league-of-legends-tcg"],
    shippingFlatCents: 299,
    freeOverCents: 17500, // confirmed: free over $175 (stated as CAD/USD)
    shippingNote: "est. C$2.99 · free over C$175",
    country: "CA",
  },

  // ---- Registry sweep (2026-09-09, scripts/sweep-registry.ts) — the CA market's
  // stores had never been checked against the official Riftbound retailer
  // registry (api.riftbound.uvsgames.com/api/v2/game-stores/), only found by
  // ad-hoc web-search batches. 248 untracked registry domains probed, 32
  // cleared MIN_SINGLES_FOR_STORE (see lib/woocommerce.ts) with a proven CAD
  // price — the single biggest gain of this sweep, several with catalogues in
  // the 500-1500+ singles range that outrank every store already tracked here.
  tapsgames: {
    key: "tapsgames",
    name: "Taps Games",
    base: "https://tapsgames.com",
    collections: ["riftbound-singles", "riftbound-origins"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 1531 in-stock singles, cur=CAD
  eclipsegames: {
    key: "eclipsegames",
    name: "Eclipse Games",
    base: "https://eclipsegames.ca",
    collections: ["high-end-riftbound", "rfitbound-events"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 863 in-stock singles, cur=CAD
  laboutiquemythique: {
    key: "laboutiquemythique",
    name: "La Boutique Mythique | Lévis",
    base: "https://laboutiquemythique.com",
    collections: ["league-of-legends-riftbound-tcg", "riftbound-origins"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 837 in-stock singles, cur=CAD
  mechagames: {
    key: "mechagames",
    name: "Mecha Games",
    base: "https://mechagames.ca",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 820 in-stock singles, cur=CAD
  fusiongamingonline: {
    key: "fusiongamingonline",
    name: "Fusion Gaming",
    base: "https://fusiongamingonline.com",
    collections: ["riftbound-champion-decks", "riftbound-origins"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 810 in-stock singles, cur=CAD
  boutiquelapioche: {
    key: "boutiquelapioche",
    name: "La Pioche",
    base: "https://boutiquelapioche.com",
    collections: ["riftbound-origins-cartes-a-lunite", "riftbound-cartes-a-lunite"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 723 in-stock singles, cur=CAD
  game3: {
    key: "game3",
    name: "Game 3 TCG & Hobby",
    base: "https://game3.ca",
    collections: ["league-of-legends-riftbound-singles-in-stock", "riftbound-spiritforged-all-products"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 680 in-stock singles, cur=CAD
  wanderingadventures: {
    key: "wanderingadventures",
    name: "Wandering Adventures",
    base: "https://wanderingadventures.ca",
    collections: ["riftbound-tcg", "riftbound-tcg-1"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 622 in-stock singles, cur=CAD
  gametime: {
    key: "gametime",
    name: "GameTime/TempsDuJeu",
    base: "https://game-time.ca",
    collections: ["riftbound-origins", "riftbound-spirited-forge"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 612 in-stock singles, cur=CAD
  northernwartable: {
    key: "northernwartable",
    name: "Northern War Table",
    base: "https://northernwartable.com",
    collections: ["riftbound-singles-test", "riftbound-single"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 598 in-stock singles, cur=CAD
  itsgametime: {
    key: "itsgametime",
    name: "Game Time Collectibles",
    base: "https://itsgametime.ca",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 588 in-stock singles, cur=CAD
  merchantsinventory: {
    key: "merchantsinventory",
    name: "Merchant's Shop",
    base: "https://merchantsinventory.ca",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 574 in-stock singles, cur=CAD
  battlegroundgames: {
    key: "battlegroundgames",
    name: "Battleground Games",
    base: "https://battlegroundgames.ca",
    collections: ["riftbound-single", "riftbound-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 552 in-stock singles, cur=CAD
  everythinggames: {
    key: "everythinggames",
    name: "Everything Games",
    base: "https://everythinggames.ca",
    collections: ["riftbound-league-of-legends", "riftbound-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 550 in-stock singles, cur=CAD
  vulcancollectibles: {
    key: "vulcancollectibles",
    name: "Vulcan Collectibles",
    base: "https://vulcancollectibles.com",
    collections: ["riftbound-singles", "riftbound-singles-main"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 465 in-stock singles, cur=CAD
  boutiquelechevalier: {
    key: "boutiquelechevalier",
    name: "Le Chevalier",
    base: "https://boutiquelechevalier.com",
    collections: ["riftbound-lol-tcg", "riftbound-unleashed"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 450 in-stock singles, cur=CAD
  freshbrewed: {
    key: "freshbrewed",
    name: "Fresh Brewed Games Ltd.",
    base: "https://freshbrewed.games",
    collections: ["riftbound", "riftbound-single"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 407 in-stock singles, cur=CAD
  legendarycollectables: {
    key: "legendarycollectables",
    name: "Legendary Collectables",
    base: "https://legendarycollectables.com",
    collections: ["riftbound-origins-singles", "riftbound-unleashed-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 396 in-stock singles, cur=CAD
  carddynasty: {
    key: "carddynasty",
    name: "Card Dynasty",
    base: "https://carddynasty.ca",
    collections: ["riftbound-league-of-legends", "riftbound-league-of-legends-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 376 in-stock singles, cur=CAD
  royaltycardsandcollectibles: {
    key: "royaltycardsandcollectibles",
    name: "Royalty Cards and Collectibles",
    base: "https://royaltycardsandcollectibles.com",
    collections: ["riftbound", "riftbound-origins-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 368 in-stock singles, cur=CAD
  cartessportivesrivesud: {
    key: "cartessportivesrivesud",
    name: "Cartes Sportives Rive Sud",
    base: "https://cartessportivesrivesud.com",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 306 in-stock singles, cur=CAD
  blackrosehobbies: {
    key: "blackrosehobbies",
    name: "Black Rose Hobbies",
    base: "https://blackrosehobbies.com",
    collections: ["riftbound-singles", "riftbound-graded"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 263 in-stock singles, cur=CAD
  madmerchantgames: {
    key: "madmerchantgames",
    name: "Mad Merchant Cards and Games Limited",
    base: "https://madmerchantgames.com",
    collections: ["riftbound", "riftbound-events"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 247 in-stock singles, cur=CAD
  hpwcards: {
    key: "hpwcards",
    name: "HPW CARDS INC.",
    base: "https://hpwcards.com",
    collections: ["riftbound-origins", "riftbound-spiritforged"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 161 in-stock singles, cur=CAD
  lotuspetalgaming: {
    key: "lotuspetalgaming",
    name: "Lotus Petal Gaming",
    base: "https://lotuspetalgaming.com",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 154 in-stock singles, cur=CAD
  "6ixtcgsmarkham": {
    key: "6ixtcgsmarkham",
    name: "The6ixtcgsMarkham",
    base: "https://6ixtcgsmarkham.ca",
    collections: ["riftbound", "riftbound-copy"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 56 in-stock singles, cur=CAD
  hobbysag: {
    key: "hobbysag",
    name: "Hobby Saguenay",
    base: "https://hobbysag.com",
    collections: ["riftbound", "riftbound-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 41 in-stock singles, cur=CAD
  eacollectibles: {
    key: "eacollectibles",
    name: "EA Collectibles",
    base: "https://eacollectibles.com",
    collections: ["riftbound", "riftbound-cards-canada"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 37 in-stock singles, cur=CAD
  silvergoblin: {
    key: "silvergoblin",
    name: "Gobelin d'Argent - Silver Goblin",
    base: "https://silvergoblin.cards",
    collections: ["all-riftbound-tcg-singles", "riftbound-single"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 21 in-stock singles, cur=CAD
  heavenscollectibles: {
    key: "heavenscollectibles",
    name: "Heaven's Collectibles & TCG",
    base: "https://heavenscollectibles.ca",
    collections: ["riftbound-singles", "riftbound-events"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // registry sweep 2026-09-09: 12 in-stock singles, cur=CAD
  // Moved from SG on 2026-10-16 (store audit). A Toronto store: CAD at
  // checkout, ships to Canada only (/meta.json), and the 2026-09-25 postage
  // probe already said so. Read with ?country=SG its every card was sold out,
  // which is why it priced nothing for weeks. As CA: 595 of 932 singles in
  // stock across the four set collections, 99% matched.
  chonkycollectibles: {
    key: "chonkycollectibles",
    name: "Chonky Collectibles",
    base: "https://chonkycollectibles.com",
    collections: ["riftbound-origins-singles", "riftbound-spiritforged-singles", "riftbound-unleashed-singles", "vendetta-singles"],
    shippingFlatCents: 0,
    freeOverCents: 0,
    shippingNote: "shipping at checkout",
    country: "CA",
  },
  // ---- Added 2026-10-16, store audit (registry sweep + research; DECISIONS.md,
  // "The store audit"). Each one's live feed was run through resolveCardId()
  // against the catalogue snapshot; the figure is in-stock singles, matched.
  // Postage is measured (shipping-rates.json); the flat figure is only the
  // labelled fallback.
  // Orangeville ON; 1,003 in stock, 99% matched.
  fantasyforged: {
    key: "fantasyforged",
    name: "Fantasy Forged",
    base: "https://fantasyforged.ca",
    collections: ["riftbound-singles", "riftbound-unleashed"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Longueuil QC; 1,139 in stock, 82% matched (misses are tokens and sealed).
  "3mana": {
    key: "3mana",
    name: "3 Mana",
    base: "https://3mana.ca",
    collections: ["riftbound-single"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Markham ON; 960 in stock, 99% matched.
  clawmebaby: {
    key: "clawmebaby",
    name: "Claw Me Baby",
    base: "https://clawmebaby.ca",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Montréal; 863 in stock, 99% matched.
  abyssgamestore: {
    key: "abyssgamestore",
    name: "Abyss Game Store",
    base: "https://abyssgamestore.com",
    collections: ["riftbound-singles-in-stock", "riftbound-singles-all"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Richmond BC; 827 in stock, 100% matched.
  drawforturn: {
    key: "drawforturn",
    name: "Draw for Turn",
    base: "https://drawforturn.ca",
    collections: ["riftbound-singles", "riftbound-promos"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Chicoutimi QC; 708 in stock, 99% matched.
  kingdomtitans: {
    key: "kingdomtitans",
    name: "Kingdom Titans",
    base: "https://kingdomtitans.cards",
    collections: ["riftbound-league-of-legends"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Terrebonne QC; 689 in stock, 99% matched.
  lecoindujeu: {
    key: "lecoindujeu",
    name: "Le Coin du Jeu",
    base: "https://lecoindujeu.ca",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Winnipeg; 673 in stock, 98% matched.
  amusengames: {
    key: "amusengames",
    name: "Amuse N Games",
    base: "https://amusengames.ca",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Lachute QC; 672 in stock, 97% matched.
  cartesleo: {
    key: "cartesleo",
    name: "Cartes Léo",
    base: "https://cartesleo.ca",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Etobicoke ON; 664 in stock, 98% matched.
  emmettstoystop: {
    key: "emmettstoystop",
    name: "Emmett's Toy Stop",
    base: "https://emmettstoystop.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Toronto; 610 in stock, 100% matched.
  animealley: {
    key: "animealley",
    name: "Anime Alley",
    base: "https://animealley.ca",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Rosemère QC; 524 in stock, 98% matched.
  jeux3dragons: {
    key: "jeux3dragons",
    name: "Jeux 3 Dragons",
    base: "https://3dragons.ca",
    collections: ["riftbound-origins-singles", "riftbound-spiritforged-singles", "riftbound-unleashed-singles", "most-recent-riftbound-set"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Laval QC; asked to be listed (suggest-a-store form and email, 2026-10-29).
  // Free shipping in Canada over C$250 by its own site; postage not yet measured.
  ultimacards: {
    key: "ultimacards",
    name: "Ultima Cards",
    base: "https://ultimacards.ca",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 25000,
    shippingNote: "est. C$8.00 · free over C$250",
    country: "CA",
  },
  // Edmonton; 338 in stock, 94% matched.
  commonboxgames: {
    key: "commonboxgames",
    name: "Common Box Games",
    base: "https://commonboxgames.com",
    collections: ["riftbound-product"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Edmonton; 280 in stock, 100% matched.
  "203collectibles": {
    key: "203collectibles",
    name: "203 Collectibles",
    base: "https://203collectibles.com",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Abbotsford BC; 268 in stock, 97% matched.
  abbyboardwalk: {
    key: "abbyboardwalk",
    name: "Abby Boardwalk",
    base: "https://abbyboardwalk.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },

  // Moved from US on 2026-10-16 (store audit). A Windsor, Ontario store: CAD,
  // ships to Canada only (/meta.json), and quoted no postage to any US address
  // on 2026-09-25. Its US prices were Shopify's currency conversion of a stock
  // no US buyer could order (1,020 "in stock" on the US market).
  cgrealm: {
    key: "cgrealm",
    name: "The CG Realm",
    base: "https://thecgrealm.com",
    collections: ["riftbound"],
    shippingFlatCents: 400,
    freeOverCents: 0,
    shippingNote: "est. C$4.00",
    country: "CA",
  },
  // Store audit, 2026-10-16, second batch (the rest of the registry sweep).
  // Markham ON; 1,432 in stock, 99% matched.
  kadoone: {
    key: "kadoone",
    name: "KadOone",
    base: "https://kadoone.ca",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Windsor ON; 873 in stock, 98% matched.
  kunaigames: {
    key: "kunaigames",
    name: "Kunai Games",
    base: "https://kunaigames.com",
    collections: ["riftbound-1"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Richmond BC; 827 in stock, 98% matched.
  thedropcardshop: {
    key: "thedropcardshop",
    name: "The Drop Card Shop",
    base: "https://thedropcardshop.com",
    collections: ["riftbound-origins", "riftbound-spiritforged", "riftbound-unleashed", "riftbound-vendetta"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // 758 in stock, 99% matched.
  torchlightgh: {
    key: "torchlightgh",
    name: "Torchlight Games and Hobbies",
    base: "https://torchlightgh.com",
    collections: ["singles-riftbound"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Markham ON; 655 in stock, all matched (the "-copy" handle is its full singles list).
  mantatrading: {
    key: "mantatrading",
    name: "Manta Trading",
    base: "https://mantatrading.com",
    collections: ["riftbound-singles-origins-copy"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Markham ON; 650 in stock, all matched. The same store as `npcollectibles` (US), which is its cross-border US listing; this is its home CAD storefront.
  npcollectiblesca: {
    key: "npcollectiblesca",
    name: "NexPack Collectibles",
    base: "https://npcollectibles.ca",
    collections: ["riftbound-origin-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Côte-Saint-Luc QC; 613 in stock, 98% matched.
  geekandco: {
    key: "geekandco",
    name: "Geek & Co.",
    base: "https://geekandco.ca",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Markham ON; 468 in stock, 97% matched.
  pvpshoppe: {
    key: "pvpshoppe",
    name: "PvP Shoppe",
    base: "https://pvpshoppe.com",
    collections: ["riftbound-instock", "riftbound-singles-legend"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Surrey BC; 348 in stock, 92% matched. Held back on 2026-09-09 for want of a Riftbound collection; it has one now.
  screenfreegames: {
    key: "screenfreegames",
    name: "Screen Free Games",
    base: "https://screenfreegames.com",
    collections: ["riftbound-singles-1", "riftbound-spritforged", "riftbound-unleashed"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Toronto; 325 in stock, 85% matched.
  sunnyhobbies: {
    key: "sunnyhobbies",
    name: "Sunny Hobbies",
    base: "https://sunnyhobbies.com",
    collections: ["riftbound-singles-tcg"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // 315 in stock, 99% matched (the handle's spelling is the store's).
  pokejeux: {
    key: "pokejeux",
    name: "PokéJeux",
    base: "https://pokejeux.ca",
    collections: ["all-rfitbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Gatineau QC; 285 in stock, 99% matched.
  manaconfluence: {
    key: "manaconfluence",
    name: "Mana Confluence",
    base: "https://manaconfluence.com",
    collections: ["riftbound-singles-in-stock"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Toronto; 243 in stock, 99% matched.
  negativezonecomics: {
    key: "negativezonecomics",
    name: "Negative Zone Comics",
    base: "https://negativezonecomics.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Montréal; 197 in stock, all matched.
  thesidedeck: {
    key: "thesidedeck",
    name: "The Side Deck",
    base: "https://thesidedeck.ca",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Markham ON; 196 in stock, 95% matched.
  masterset: {
    key: "masterset",
    name: "MasterSet Co.",
    base: "https://masterset.ca",
    collections: ["riftbound-singles", "riftbound-spiritforged"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Vaughan ON; 126 in stock, 95% matched.
  newrealmgames: {
    key: "newrealmgames",
    name: "New Realm Games",
    base: "https://newrealmgames.com",
    collections: ["riftbound-singles"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },
  // Markham ON; 137 in stock, 84% matched.
  springerhobbies: {
    key: "springerhobbies",
    name: "Springer Hobbies",
    base: "https://springerhobbies.com",
    collections: ["riftbound"],
    shippingFlatCents: 800,
    freeOverCents: 0,
    shippingNote: "est. C$8.00",
    country: "CA",
  },

  // ---- Canadian leads checked and NOT added ----------------------------------
  // Registry sweep (2026-09-09): 248 untracked CA registry domains probed beyond
  // this hand-built list; 216 rejected or already tracked under another domain.
  // Full per-store verdicts in scratch/sweep-registry.json.
  //   - screenfreegames.com (BC/Alberta) — confirmed Canadian in the US batch, but
  //     no live Riftbound collection could be confirmed this pass. Not added
  //     rather than added-on-a-guess; re-check and add if they stock it.
  //   - untouchables.ca, wizardstower.com, coretcg.com, threekingsloot.com,
  //     cartamagica.com, fusiongamingonline.com, vortexgames.ca, gauntletgames.ca
  //     — real Canadian TCG stores, but no Riftbound collection surfaced in
  //     search this pass. Worth a direct re-check when someone has live network
  //     access; absence of a search hit is not proof of absence of stock.

  // ---- Eurozone stores (country: "EU"; prices in EUR via ?country=ES) --------
  // Twelve stores across six countries (DE 4, IT 3, ES 2, AT/PT/NL 1 each).
  //
  // ── WHY TWELVE AND NOT NINETY-SIX ────────────────────────────────────────────
  // This list was 96 stores for about an hour on 2026-08-23, and that number was
  // close to meaningless. It was ranked on RAW IN-STOCK PRODUCT COUNT inside a
  // store's Riftbound collections — which counts booster boxes, playmats, sleeves
  // and tournament tickets. Re-measured on the only thing that makes a store a
  // price source (in-stock listings carrying a COLLECTOR NUMBER, i.e. ones the
  // importer can actually match to a card), 60 of those 96 Shopify stores turned
  // out to have FIVE between them clearing ten singles, and the 36 WooCommerce
  // stores had none at all.
  //
  // Every store below clears MIN_SINGLES_FOR_STORE (see lib/woocommerce.ts) on a
  // live probe: `npx tsx scripts/probe-eu-stores.ts`. Their measured in-stock
  // singles counts, at the time of adding, are on each entry — not decoration,
  // but the number to re-check when one of these looks wrong.
  //
  // ── THE HONEST CEILING, NOW MEASURED AGAINST THE FULL REGISTRY ──────────────
  // ELEVEN is what exists, and this is no longer an inference from however many
  // domains a search happened to surface. UVS Games publishes the authoritative
  // Riftbound retailer list — the data behind locator.riftbound.uvsgames.com — and
  // it was pulled in full: 8,445 stores worldwide, 2,047 in the eurozone, 951
  // unique shop domains once social-media "websites" are dropped.
  //
  //   * 421 domains from a multi-lane research sweep      -> 10 clear the bar
  //   * 581 registry domains NOT in that sweep, full probe ->  0 clear the bar
  //   * language-specific searches in ES/DE/IT/NL/FR/PT    ->  1 (Lichcards)
  //
  // Re-run it yourself with `npx tsx scripts/probe-eu-stores.ts --registry`
  // before spending another pass on discovery. Two independent exhaustive sweeps
  // returning the same eleven stores was the answer — and a twelfth (added
  // 2026-09-05) doesn't undo that: Battle Bear Kaiserslautern (battlebearkl,
  // battle-bear-kl.de) is a second, separately-run storefront for the same
  // Battle Bear brand already tracked here as Saarbrücken (battlebearsb) — one
  // brand, two physical locations, two domains, same precedent as
  // pokebox/pokeboxusa and the Danireon US/CA pair elsewhere in this file — not
  // a gap either sweep missed.
  //
  // The structural reason, which matters more than the number: European singles
  // trading is concentrated on CARDMARKET and CARDTRADER, not on individual
  // webshops. Both are marketplaces, and this repo deliberately keeps
  // marketplaces out of RETAILERS (see the Fetch TCG note in
  // lib/pending-platforms.ts for why — they double-count stock that is also
  // listed directly, and they need their own adapter, not a retailers.ts row).
  //
  // Getting EU price coverage past twelve shops therefore means a REFERENCE
  // source, not more stores. Cardmarket is wired for exactly that as of
  // 2026-08-23 — including a native-EUR row that needs no FX conversion, which
  // makes it a better fit for this market than for any other — and is
  // feature-gated off pending a redisplay licence. See lib/cardmarket.ts. That
  // is the actual unblock.
  //
  // SHIPPING: unverified placeholder estimates (€4.95 · free over €60), uniform
  // so nobody mistakes them for researched per-store rates. Ten of the twelve
  // publish a real policy page and are in STORES_WITH_POLICY. The estimate is
  // weaker here than in any other market — a EU shopper routinely buys across a
  // border, where postage runs several times the domestic rate — so the
  // delivered-cost ranking is right within a country and optimistic across one.
  manamarketeu: {
    key: "manamarketeu",
    name: "Mana Market EU",
    base: "https://manamarket.eu",
    // AT · 814 in-stock singles when probed 2026-08-23
    collections: ["riftbound-display", "riftbound-single", "riftbound", "riftbound-singles"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  },
  universetcg: {
    key: "universetcg",
    name: "Universe TCG",
    base: "https://www.universetcg.com",
    // ES · 750 in-stock singles when probed 2026-08-23
    collections: ["riftbound", "riftbound-spiritforged", "riftbound-vendetta", "riftbound-unleashed"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  },
  endturn: {
    key: "endturn",
    name: "End Turn",
    base: "https://www.endturn.pt",
    // PT · 697 in-stock singles when probed 2026-08-23
    collections: ["riftbound-single", "riftbound", "unleashed-riftbound", "riftbound-champion-decks"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  },
  lichcards: {
    key: "lichcards",
    name: "Lichcards",
    base: "https://lichcards.nl",
    // NL · 570 in-stock singles when probed 2026-08-23
    collections: ["riftbound-single", "riftbound", "riftbound-display", "riftbound-champion-decks"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  },
  trinketmage: {
    key: "trinketmage",
    name: "Trinket Mage",
    base: "https://trinket-mage.eu",
    // DE · 551 in-stock singles when probed 2026-08-23
    collections: ["riftbound-single", "riftbound-origins", "riftbound-champion-decks", "riftbound-display"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  },
  elduelista: {
    key: "elduelista",
    name: "El Duelista",
    base: "https://www.elduelista.com",
    // ES · 521 in-stock singles when probed 2026-08-23
    collections: ["riftbound-tcg-promo", "riftbound-champion-decks", "riftbound-display", "accesorios-riftbound"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  },
  trextcg: {
    key: "trextcg",
    name: "T-REX TCG",
    base: "https://www.t-rextcg.com",
    // IT · 514 in-stock singles when probed 2026-08-23
    collections: ["riftbound", "riftbound-single", "riftbound-champion-decks", "unleashed-riftbound"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  },
  gsgameon: {
    key: "gsgameon",
    name: "GS-GameOn",
    base: "https://www.gs-gameon.com",
    // IT · 472 in-stock singles when probed 2026-08-23
    collections: ["riftbound", "riftbound-card-game-unleashed", "riftbound-league-of-legends-tcg-vendetta", "riftbound-display"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  },
  battlebearsb: {
    key: "battlebearsb",
    name: "Battle Bear Saarbr\u00fccken",
    base: "https://www.battle-bear-sb.de",
    // DE · 205 in-stock singles when probed 2026-08-23
    collections: ["riftbound-league-of-legends-tcg", "riftbound-events", "riftbound-einzelkarten", "riftbound-single"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  },
  // A second, separately-run Battle Bear location (see the EU section comment
  // above) — same brand as battlebearsb, different city and domain.
  battlebearkl: {
    key: "battlebearkl",
    name: "Battle Bear Kaiserslautern",
    base: "https://battle-bear-kl.de",
    // DE · 662 in-stock singles when probed 2026-09-05, EUR confirmed under
    // ?country=ES (Spain-anchored country selector reads "Spain (EUR €)")
    collections: ["riftbound-einzelkarten", "riftbound-league-of-legends-tcg"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  },
  timetwister: {
    key: "timetwister",
    name: "Timetwister Games",
    base: "https://timetwistergames.it",
    // IT · 114 in-stock singles when probed 2026-08-23
    collections: ["rfb-riftbound", "riftbound", "riftbound-single", "unleashed-riftbound"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  },
  nordiclegends: {
    key: "nordiclegends",
    name: "Nordic Legends",
    base: "https://nordic-legends.com",
    // DE · 86 in-stock singles when probed 2026-08-23
    collections: ["riftbound-display", "riftbound", "riftbound-single", "riftbound-champion-decks"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  },

  // ---- Added 2026-10-16, store audit (registry sweep + research; DECISIONS.md,
  // "The store audit"). Each one's live feed was run through resolveCardId()
  // against the catalogue snapshot; the figure is in-stock singles, matched.
  // Postage is measured (shipping-rates.json); the flat figure is only the
  // labelled fallback.
  // Broni, Italy; 658 in stock, 89% matched. Back after the 2026-08-23 cut, which it did not clear then.
  fireanddice: {
    key: "fireanddice",
    name: "Fire and Dice",
    base: "https://fireanddice.it",
    collections: ["riftbound-single", "unleashed-riftbound"],
    shippingFlatCents: 500,
    freeOverCents: 0,
    shippingNote: "est. €5.00",
    country: "EU",
  },
  // Prague; a Czech store that charges EUR to a ?country=ES cart (/cart.js); 359 in stock, 92% matched.
  cardsbeyond: {
    key: "cardsbeyond",
    name: "Cards Beyond",
    base: "https://cardsbeyond.com",
    collections: ["riftbound-origins-singles", "riftbound-spiritforged-singles", "riftbound-common-cards", "riftbound-rare-cards", "riftbound-epic-cards", "riftbound-alternate-art-cards", "riftbound-overnumbered-cards", "riftbound-rune-cards"],
    shippingFlatCents: 500,
    freeOverCents: 0,
    shippingNote: "est. €5.00",
    country: "EU",
  },

  // Store audit, 2026-10-16, second batch (the rest of the registry sweep).
  // Spain; 1,247 in stock, 96% matched.
  spellnexus: {
    key: "spellnexus",
    name: "SpellNexus",
    base: "https://spellnexus.com",
    collections: ["riftbound-single", "unleashed-riftbound"],
    shippingFlatCents: 500,
    freeOverCents: 0,
    shippingNote: "est. €5.00",
    country: "EU",
  },
  // Turin, Italy; 1,046 in stock, 90% matched.
  shopponistore: {
    key: "shopponistore",
    name: "Shopponi Store",
    base: "https://shopponistore.com",
    collections: ["carte-singole-riftbound"],
    shippingFlatCents: 500,
    freeOverCents: 0,
    shippingNote: "est. €5.00",
    country: "EU",
  },

  // ---- Eurozone leads found and NOT added ------------------------------------
  //   - latiendascum.com — the store that ASKED to be listed (an inbound request
  //     naming the Spanish market, 2026-08-23), and the reason this market exists
  //     at all. It is a real Spanish shop and it is NOT added, because it runs
  //     PrestaShop, not Shopify: /products.json and /collections.json both return
  //     its 404 template, so discoverRiftboundCollections()/fetchCollection()
  //     would build the wrong endpoint shape entirely and silently find nothing —
  //     the store would appear on /stores/tracked with a store page that never
  //     shows a single price. That is worse for them than not being listed. This
  //     is a platform gap, not a permission one: its robots.txt allows `*` (it
  //     disallows named AI crawlers only). See lib/pending-platforms.ts.
  //   - ~27 further Spanish shops on PrestaShop and ~72 more eurozone shops on
  //     WooCommerce, same blocker, same file.
  //   - The 292 probe rejections are not all platform gaps: most are Shopify
  //     stores with no Riftbound collection or no in-stock singles, and a handful
  //     serve a non-EUR currency to a ?country=ES request. Re-run the probe before
  //     assuming any of them is still a "no" — several are clearly growing.


  // ---- Store audit 2026-10-28 (scripts/sweep-registry.ts over the UVS registry
  // plus every store the sister sites track; DECISIONS.md "Store audit: 43 stores
  // added") — in-stock Riftbound singles counted live, currency proven ----
  goodgamesmorley: {
    key: "goodgamesmorley",
    name: "Good Games Morley",
    base: "https://goodgamesmorley.com.au",
    collections: ["see-more-riftbound"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // sweep 2026-10-28: 1365 in-stock singles, cur=AUD
  wonderlandgames: {
    key: "wonderlandgames",
    name: "Wonderland Games",
    base: "https://wonderlandgames.com.au",
    collections: ["riftbound-league-of-legends-tcg"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // sweep 2026-10-28: 1168 in-stock singles, cur=AUD
  steelcitygames: {
    key: "steelcitygames",
    name: "Steel City Games",
    base: "https://steelcitygames.com.au",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // sweep 2026-10-28: 1091 in-stock singles, cur=AUD
  teamcardtitan: {
    key: "teamcardtitan",
    name: "Team Card Titan",
    base: "https://teamcardtitan.com",
    collections: ["riftbound-league-of-legends", "riftbound-league-of-legends-1", "explore-all-riftbound"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // sweep 2026-10-28: 881 in-stock singles, cur=AUD
  irresistibleforcetcg: {
    key: "irresistibleforcetcg",
    name: "Irresistible Force TCG",
    base: "https://tcg.irresistibleforce.com.au",
    collections: ["riftbound-tcg"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // sweep 2026-10-28: 745 in-stock singles, cur=AUD
  mayhemcollectables: {
    key: "mayhemcollectables",
    name: "Mayhem Collectables",
    base: "https://mayhemcollectables.com.au",
    collections: ["riftbound", "riftbound-1", "all-riftbound-products", "hot-singles-riftbound"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // sweep 2026-10-28: 375 in-stock singles, cur=AUD
  crystalcollectables: {
    key: "crystalcollectables",
    name: "Crystal Collectables TCG",
    base: "https://crystalcollectablestcg.com.au",
    collections: ["riftbound", "riftbound-vendetta"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // sweep 2026-10-28: 327 in-stock singles, cur=AUD
  thecombatcompany: {
    key: "thecombatcompany",
    name: "The Combat Company",
    base: "https://thecombatcompany.com",
    collections: ["riftbound-tcg", "quokka-riftbound", "quokka-riftbound-copy"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // sweep 2026-10-28: 265 in-stock singles, cur=AUD
  gggreensborough: {
    key: "gggreensborough",
    name: "Good Games Greensborough",
    base: "https://gggreensborough.com.au",
    collections: ["riftbound"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // sweep 2026-10-28: 212 in-stock singles, cur=AUD
  groovycollectables: {
    key: "groovycollectables",
    name: "Groovy Collectables",
    base: "https://groovycollectables.com.au",
    collections: ["riftbound-league-of-legends"],
    shippingFlatCents: 200,
    freeOverCents: 5000,
    shippingNote: "est. $2.00 · free over $50",
  }, // sweep 2026-10-28: 83 in-stock singles, cur=AUD
  desertcitygames: {
    key: "desertcitygames",
    name: "Desert City Games",
    base: "https://desertcitygamestcg.ca",
    collections: ["riftbound", "riftbound-starter-decks", "riftbound-upcoming-new-releases"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 1403 in-stock singles, cur=CAD
  paradoxtcg: {
    key: "paradoxtcg",
    name: "ParadoxTCG",
    base: "https://paradoxtcg.com",
    collections: ["riftbound-singles-1", "riftbound-unleashed", "riftbound-set-origins", "riftbound-vendetta"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 1181 in-stock singles, cur=CAD
  hfxgames: {
    key: "hfxgames",
    name: "HFX Games",
    base: "https://hfxgames.com",
    collections: ["riftbound-events"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 1177 in-stock singles, cur=CAD
  seatoskygames: {
    key: "seatoskygames",
    name: "SeaToSky Games",
    base: "https://seatoskygames.com",
    collections: ["riftbound-promotional-cards"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 956 in-stock singles, cur=CAD
  fafnirshoard: {
    key: "fafnirshoard",
    name: "Fafnir's Hoard",
    base: "https://fafnirshoard.ca",
    collections: ["latest-riftbound"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 913 in-stock singles, cur=CAD
  beardycards: {
    key: "beardycards",
    name: "BeardyCards",
    base: "https://beardycards.com",
    collections: ["league-of-legends-riftbound", "league-of-legends-riftbound-decks", "riftbound"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 848 in-stock singles, cur=CAD
  exorgames: {
    key: "exorgames",
    name: "Exor Games",
    base: "https://exorgames.com",
    collections: ["all-riftbound", "riftbound-radiance"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 841 in-stock singles, cur=CAD
  dragoncardsandgames: {
    key: "dragoncardsandgames",
    name: "Dragon Cards & Games",
    base: "https://tcg.dragoncardsandgames.com",
    collections: ["riftbound"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 748 in-stock singles, cur=CAD
  realmhoppers: {
    key: "realmhoppers",
    name: "Realm Hoppers",
    base: "https://realmhoppers.com",
    collections: ["riftbound-tcg-in-stock-singles", "riftbound-vendetta-in-stock-singles", "riftbound-vendetta-in-stock-singles-copy", "riftbound-spiritforged-in-stock-singles-copy"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 737 in-stock singles, cur=CAD
  trinityhobby: {
    key: "trinityhobby",
    name: "Trinity Hobby",
    base: "https://trinityhobby.com",
    collections: ["lol-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 698 in-stock singles, cur=CAD
  deckoutgaming: {
    key: "deckoutgaming",
    name: "Deck Out Gaming",
    base: "https://deckoutgaming.ca",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 651 in-stock singles, cur=CAD
  collectedition: {
    key: "collectedition",
    name: "Collect-Edition",
    base: "https://cards.collect-edition.com",
    collections: ["riftbound-all", "riftbound-in-stock-over-15"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 649 in-stock singles, cur=CAD
  boardgamebliss: {
    key: "boardgamebliss",
    name: "Board Game Bliss",
    base: "https://boardgamebliss.com",
    collections: ["riftbound-single", "riftbound-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 275 in-stock singles, cur=CAD
  cardcaster: {
    key: "cardcaster",
    name: "Card Caster Games",
    base: "https://cardcastergames.com",
    collections: ["league-of-legends-riftbound"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 270 in-stock singles, cur=CAD
  tkotoyco: {
    key: "tkotoyco",
    name: "TKO Toy Co",
    base: "https://tkotoyco.com",
    collections: ["riftbound-singles-1"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 263 in-stock singles, cur=CAD
  gamerslair: {
    key: "gamerslair",
    name: "Gamer's Lair (Duel Kingdom)",
    base: "https://duelkingdom.ca",
    collections: ["restocked-riftbound-singles"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 194 in-stock singles, cur=CAD
  pokegemsmtl: {
    key: "pokegemsmtl",
    name: "Poke Gems MTL",
    base: "https://pokegemsmtl.com",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 166 in-stock singles, cur=CAD
  letsplaycards: {
    key: "letsplaycards",
    name: "Let's Play! Cards and Games",
    base: "https://skafexpress.ca",
    collections: ["buylist-riftbound-cards", "riftbound", "one-piece-card-singles-copy"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 124 in-stock singles, cur=CAD
  infinitycards: {
    key: "infinitycards",
    name: "Infinity Cards & Collectibles",
    base: "https://infinitycards.ca",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 105 in-stock singles, cur=CAD
  championcitygames: {
    key: "championcitygames",
    name: "Champion City Games",
    base: "https://championcitygames.ca",
    collections: ["riftbound-new-arrivals"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 98 in-stock singles, cur=CAD
  cardboardhero: {
    key: "cardboardhero",
    name: "Cardboard Hero",
    base: "https://cardboardhero.com",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 69 in-stock singles, cur=CAD
  luniversdelacarte: {
    key: "luniversdelacarte",
    name: "L'univers de la carte",
    base: "https://luniversdelacarte.ca",
    collections: ["surplus-riftbound", "riftbound-promo"],
    shippingFlatCents: 299,
    freeOverCents: 7500,
    shippingNote: "est. C$2.99 · free over C$75",
    country: "CA",
  }, // sweep 2026-10-28: 43 in-stock singles, cur=CAD
  lakecards: {
    key: "lakecards",
    name: "Lake Cards",
    base: "https://lakecards.de",
    collections: ["riftbound", "riftbound-starter-decks", "riftbound-display", "unleashed-riftbound"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  }, // sweep 2026-10-28: 725 in-stock singles, cur=EUR
  ohanagiochi: {
    key: "ohanagiochi",
    name: "Ohana Giochi",
    base: "https://ohanagiochi.com",
    collections: ["riftbound", "unleashed-riftbound"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  }, // sweep 2026-10-28: 553 in-stock singles, cur=EUR
  tradingcardsxxx: {
    key: "tradingcardsxxx",
    name: "Tradingcardsxxx",
    base: "https://tradingcardsxxx.fr",
    collections: ["riftbound-league-of-legends-tcg", "displays-riftbound", "decks-riftbound", "coffrets-packs-riftbound"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  }, // sweep 2026-10-28: 311 in-stock singles, cur=EUR
  magicianscircle: {
    key: "magicianscircle",
    name: "Magician's Circle",
    base: "https://magicians-circle.com",
    collections: ["riftbound", "unleashed-riftbound"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  }, // sweep 2026-10-28: 175 in-stock singles, cur=EUR
  retroempire: {
    key: "retroempire",
    name: "Retro Empire Gaming",
    base: "https://retro-empire.nl",
    collections: ["league-of-legends-riftbound", "riftbound", "unleashed-riftbound"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  }, // sweep 2026-10-28: 125 in-stock singles, cur=EUR
  jgccollectables: {
    key: "jgccollectables",
    name: "JGC Collectables",
    base: "https://jgc-collectables.co.uk",
    collections: ["riftbound"],
    shippingFlatCents: 150,
    freeOverCents: 3000,
    shippingNote: "est. £1.50 · free over £30",
    country: "UK",
  }, // sweep 2026-10-28: 199 in-stock singles, cur=GBP
  levelupgamesmd: {
    key: "levelupgamesmd",
    name: "Level Up Games MD",
    base: "https://levelupgamesmd.com",
    collections: ["riftbound"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // sweep 2026-10-28: 483 in-stock singles, cur=USD
  triadgroup: {
    key: "triadgroup",
    name: "Triad Cards and Gaming",
    base: "https://triadgroup.shop",
    collections: ["riftbound", "riftbound-all-product", "riftbound-pre-sale"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // sweep 2026-10-28: 401 in-stock singles, cur=USD
  pokecollect: {
    key: "pokecollect",
    name: "Poke-Collect",
    base: "https://poke-collect.com",
    collections: ["riftbound-singles", "riftbound-single"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // sweep 2026-10-28: 72 in-stock singles, cur=USD
  hastygoblingames: {
    key: "hastygoblingames",
    name: "Hasty Goblin Games",
    base: "https://hastygoblingames.com",
    collections: ["riftbound", "riftbound-origins", "riftbound-spiritforged", "riftbound-1"],
    shippingFlatCents: 250,
    freeOverCents: 5000,
    shippingNote: "est. US$2.50 · free over US$50",
    country: "US",
  }, // sweep 2026-10-28: 64 in-stock singles, cur=USD
  // US sweep 2026-11-25 (scripts/store-candidates.ts over the 454 US shops TCG Prices
  // lists): the two that cleared every check (Columbus Card Shop also passed, but its online
  // store is not taking orders: tests/store-audit.test.ts), 20+ in-stock singles on our cards and
  // 80%+ of the collection matching. Solacido was turned away in September for bare
  // card names; its "riftbound" collection now reads 754 in-stock singles that match.
  castlegameshoppe: {
    key: "castlegameshoppe",
    name: "The Castle Games",
    base: "https://castlegameshoppe.com",
    collections: ["riftbound-single"],
    shippingFlatCents: 899,
    freeOverCents: 0,
    shippingNote: "US$8.99 Economy (probed 2026-11-25) · no free-shipping threshold",
    country: "US",
  }, // sweep 2026-11-25: 154 in-stock singles match, cur=USD
  solacido: {
    key: "solacido",
    name: "Solacido",
    base: "https://solacido.com",
    collections: ["riftbound"],
    shippingFlatCents: 679,
    freeOverCents: 0,
    shippingNote: "US$6.25-7.43 Ground Advantage, US$2.09 letter (probed 2026-11-25) · no free-shipping threshold",
    country: "US",
  }, // sweep 2026-11-25: 754 in-stock singles match, cur=USD
  // EU sweep 2026-11-26 (scripts/store-candidates.ts over the eurozone shops the sister sites
  // vet): the two that cleared every check, 20+ in-stock singles on our cards and 80%+ of the
  // collection matching. Postage is the EU section's uniform placeholder until the shipping
  // probe measures them (shipping-rates.json "unmeasured").
  tcgking: {
    key: "tcgking",
    name: "TCGKing",
    base: "https://tcgking.nl",
    collections: ["riftbound-all"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  }, // EU sweep 2026-11-26: 270 in-stock singles match, cur=EUR (NL)
  tcgstars: {
    key: "tcgstars",
    name: "TCG Stars",
    base: "https://www.tcgstars.nl",
    collections: ["riftbound-single", "riftbound", "radiance-en", "riftbound-display"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  }, // EU sweep 2026-11-26: 450 in-stock singles match, cur=EUR (NL)
  mytradingcards: {
    key: "mytradingcards",
    name: "Sit and Game by My-Tradingcards",
    base: "https://my-tradingcards.de",
    collections: ["riftbound", "riftbound-single", "weitere-riftbound-produkte", "riftbound-booster-displays"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  }, // UK and EU sweep 2027-01-02: 318 in-stock singles match, cur=EUR (DE); was sealed only
  facetofacegamesnl: {
    key: "facetofacegamesnl",
    name: "Face to Face Games NL",
    base: "https://facetofacegames.nl",
    collections: ["riftbound", "riftbound-single"],
    shippingFlatCents: 495,
    freeOverCents: 6000,
    shippingNote: "est. €4.95 · free over €60",
    country: "EU",
  }, // UK and EU sweep 2027-01-02: 1,020 in-stock singles match, cur=EUR (NL)
};

export const RETAILER_LIST = Object.values(RETAILERS);

// Stores taken OUT of RETAILERS whose rows must also leave the database. The
// importer only ever visits stores in RETAILER_LIST, so without this a removed
// store's last prices would stay on card pages indefinitely. Each entry records
// the evidence it was removed on; a key can be dropped from this list once a
// price run has logged its purge.
//
//   e4cards  2026-09-23 — /collections/riftbound-singles returns 0 products and
//            the store's collection sitemap has no Riftbound handle at all (it
//            now lists MTG, Pokémon and events only). store-health had it
//            "stale: no successful fetch in 202h" with 138 listings still live.
//   knightlygaming, obsidiangames  2026-10-16 store audit — 3 products each,
//            none in stock (Knightly's one collection is OP promos; Obsidian's
//            singles collections were last touched in June).
//   The 105 GHOST stores below, 2026-10-16 (owner: "get rid of the stores that
//            … have been dead"): dropped from the registry when the EU list went
//            from 96 stores to 12 (2026-08-23), when NZ was retired, and in
//            earlier sealed passes, but never listed here, so their rows stayed.
//            With the two below, the 2026-10-15 export held 7,026 of their card
//            rows (4,206 "in stock") and 935 sealed (390), last written in
//            August or September. This is
//            the purge DECISIONS.md "The audit's 'sell-outs' were stores we
//            stopped reading" (2026-10-15) held back for the owner's go-ahead.
//            Four of the 109 ghosts are back in the registry and are not here:
//            fireanddice (EU), onecollectiblestcg, manapro and sccollection (SG).
export const DECOMMISSIONED_RETAILERS: readonly string[] = [
  // HBT Collectables (hbtcollectables.com, AU) asked not to be linked (2026-11-04,
  // legal notice to the owner). Removed from every site; see DECISIONS.md.
  "hbtcollectables",
  // Failed store vetting 2026-11-02 (docs/store-vetting.md): a domain under a year
  // old with no contact details, policies or footprint anywhere.
  "foxandfable",
  "e4cards",
  "knightlygaming",
  "obsidiangames",
  // AU (3)
  "goodgames", "shuffled", "vaultgames",
  // CA (1)
  "blackknight",
  // EU (78)
  "azcardgames", "baruzcard", "battlebear", "boostertcg", "breakthecase", "brickznmore",
  "cardcorner", "cardcrack", "cardknights", "cardverse", "cardzone", "cityofcards",
  "collectorstore", "coolupcards", "dctrading", "drawphase", "egdgamesmeepledin", "elius",
  "elturnoextra", "exchangeplayinvest", "factorycards", "freakcorp", "freakshowstore",
  "frikigalaxy", "fuhrious", "fumetteriageco", "g3skediog3tcg", "gamersacademy", "gamestcg",
  "garajeux", "grillecards", "hobbyshopwargames", "holoplazatcg", "houseofgames", "ikigaicomics",
  "industria61", "isengard", "jjcollection", "jupiterjuegos", "kardsgreifswald", "laescotilla",
  "laroccawargaming", "lecoindesbarons", "lepotoryko", "lmshandel", "lotusvalley", "loufoque",
  "ludusbelli", "mabasso", "magicomens", "manavortexshop", "maxireves", "metamorfo",
  "metamorphcenter", "miceliongames", "montalfan", "mulligantiendamulligan", "outpostbrussels",
  "ozjuegos", "panterland", "planeswalkersvalencia", "sarumangames", "sgames", "shoptcg",
  "side7", "tcgfamily", "tcglevel", "templarsarena", "thebigbanggames", "threestones", "topdeck",
  "treasurehub", "tsukicenter", "uproma", "vaultofdelights", "venturagames", "versusgamecenter",
  "zillerstore",
  // NZ (10)
  "beagames", "calicokeep", "cardbotnz", "cardmasters", "cardmerchant", "gameroost", "gamingdna",
  "ironknight", "shuffleandcut", "tcgcollectornz",
  // SG (5)
  "avidcollectors", "flagshipgames", "gameacademia", "greyogre", "onemtg",
  // UK (5)
  "cardvault", "gatheringgames", "harlequins", "nostalgiatcg", "travellingman",
  // US (3)
  "151collectables", "millenniumgames", "totalescape",
];

// Stores moved from RETAILERS to lib/sealed-stores.ts: their SINGLES rows must
// go (nothing reads them for singles any more, so they would never expire) but
// their sealed rows are still refreshed under the same key, so they are not
// DECOMMISSIONED. 2026-10-16 store audit (DECISIONS.md, "The store audit").
export const SINGLES_RETIRED_RETAILERS: readonly string[] = ["hobbycollectorsaustralia", "zatugames", "goblingaming", "gamerslodge", "rollnplay"];

// Past this age, a store that returns no products has its rows expired rather
// than kept. One bad run keeps yesterday's prices; three days is a store that
// has stopped answering, and a price nobody can buy at. Above store-health's 30h
// "stale" alert on purpose, so the alert fires first.
export const STORE_ROWS_MAX_AGE_H = 72;

// The market a store serves (defaults to AU for the original stores).
export function retailerCountry(retailerKey: string): NonNullable<RetailerInfo["country"]> {
  return RETAILERS[retailerKey]?.country ?? "AU";
}

// (shippingCents()/deliveredCents() — a store's guessed flat postage — were
// removed 2026-09-25 with nothing calling them: postage is measured now, see
// lib/shipping.ts's shippingFor().)

// The shipping cost for a single listing — returned ONLY when we genuinely know it.
// eBay's Browse API gives a real per-listing figure (including 0 = seller states
// free post), so those are exact. Since 2026-09-23 so does the US TCGplayer row:
// it quotes one specific listing, and TCGplayer's search preview carries that
// listing's own US shipping, stored on the row. Everywhere else (Shopify stores,
// TCGplayer's market-price reference rows) postage is calculated at checkout and
// we don't actually know it, so we return `null` = "unknown" rather than a
// fabricated flat estimate. Accuracy over exhaustiveness — wrong delivery prices
// erode trust (and drew user complaints).
export function effectiveShippingCents(rowShippingCents: number | null): number | null {
  return rowShippingCents;
}

// Stores with a verified Shopify shipping-policy page (all at /policies/shipping-policy).
// We can't reliably parse a flat rate from the free-text policy, so rather than
// fabricate a number we link customers straight to the policy for the real current
// rate. (Verified by probing every store; 42/45 have one.)
const STORES_WITH_POLICY = new Set([
  "cherry", "finalboss", "plenty", "adventurers", "manamarket", "cardbot", "ggadelaide",
  "mintcollectables", "cardhub", "pokebox", "spellroo", "spindown",
  "gamesarena88",
  "bardsandcards", "mythicstore",
  "cgrealm", "danireon", "punkouter", "gglegends", "stompinggrounds", "cardboardanddie",
  "mistymountain", "npcollectibles", "capefear", "hobbiesville", "mysterymtg",
  // Note: "gamersguildaz", "kanzengames", "hauntedgamecafe", "hobbyaddicts" were
  // removed from here — they'd been added, verified, then later dropped from
  // RETAILERS (like the Common Ground Games/Riftgate/etc. batch documented near
  // onboardgaming above), but this Set was never cleaned up to match. Harmless at
  // runtime (shippingPolicyUrl() guards on RETAILERS[key] existing) but stale, and
  // it's exactly the kind of drift that made the homepage/tracked-page store counts
  // disagree — see the count-consistency fix in src/app/page.tsx. kanzengames is
  // back in RETAILERS (CA section, re-verified 2026-09-05) but deliberately not
  // re-added here — its shipping-policy page hasn't been re-confirmed, so it
  // shows the estimate rather than risking a link to a page nobody's checked.
  // UK
  "thistletavern", "cardgoblin", "axionnow", "spellboundgames", "totalcards",
  "boardsandswords", "forbiddenplanet",
  "monstercardcorner",
  // UK round 2 — each fetched this session and confirmed to serve a real
  // /policies/shipping-policy page. The other four of that batch (Evolution,
  // Living Realms, Roll N Play, Knightly Gaming) 404 there and are deliberately
  // left out, so they keep showing the estimate rather than linking a dead page.
  "yardsgames", "redsun", "dicesaloon", "impactleague", "bulwarkgames",
  "unioncounty", "moxinthehole", "seventhcity",
  // SG — the first Singapore entry here. Only this one of the round-5 batch
  // publishes a policy page; the rest (incl. the big three singles catalogues) 404.
  "tefuda",
  // EU — the nine of eleven that publish a real /policies/shipping-policy page,
  // each confirmed on a live probe. End Turn and T-REX TCG 404 there and keep
  // showing the estimate rather than linking a dead page. Worth more here than in
  // any other market: the €4.95 placeholder is a DOMESTIC figure and a
  // cross-border EU order costs well above it, so the store's own policy page is
  // the only honest number for most of these orders.
  "manamarketeu", "universetcg", "lichcards", "trinketmage",
  "elduelista", "gsgameon", "battlebearsb", "battlebearkl", "timetwister",
  "nordiclegends",
  // CA — two of the three stores added from the suggestion queue on 2026-09-10.
  // Boutique Hobby Expert is deliberately absent: its /policies/shipping-policy
  // returns 200 but with an EMPTY body, which is the one case a 200 does not
  // prove — linking there would send a shopper to a blank page rather than a
  // rate, which is worse than showing the estimate.
  "altf4", "cardbrawlers",
  // Registry sweep (2026-09-09, scripts/sweep-registry.ts) — every AU/US/CA
  // registry-sweep store below whose /policies/shipping-policy page actually
  // resolved, confirmed on the same live probe that measured its singles count.
  // AU
  "trollaustraliamelb", "inngames", "obsessiongaming", "hobbycollectorsaustralia",
  "reefsidegames", "acecollectibles",
  // US
  "blackvaultgaming", "wolfdentcg", "gachaboba", "nexustabletopgames",
  "fabricatorsforge", "lapinetabletopgaming", "troveofcollectibles", "impactgamingcenter",
  // CA
  "tapsgames", "kanzengames", "eclipsegames", "laboutiquemythique", "mechagames",
  "fusiongamingonline", "boutiquelapioche", "game3", "wanderingadventures", "gametime",
  "northernwartable", "itsgametime", "merchantsinventory", "everythinggames",
  "vulcancollectibles", "boutiquelechevalier", "legendarycollectables", "carddynasty",
  "cartessportivesrivesud", "blackrosehobbies", "hpwcards",
  "6ixtcgsmarkham", "eacollectibles", "silvergoblin", "heavenscollectibles",
  // 2026-09-23 US registry sweep — each serves /policies/shipping-policy.
  "thewarpgate", "gatorscardden", "wulfgaming", "larrysgamestore",
]);

// The store's shipping-policy page URL, or null if it doesn't have one / isn't a store.
//
// /policies/shipping-policy is a SHOPIFY path — it is Shopify that publishes
// merchant policies at fixed URLs, and no other platform does. A WooCommerce shop
// puts its shipping terms on whatever page its owner made, so there is no URL to
// derive. The platform check is here rather than left to "just don't add Woo keys
// to the Set" because that convention is invisible at the call site and one wrong
// entry would send shoppers to a 404 in place of a shipping cost — worse than the
// estimate it was meant to improve on.
export function shippingPolicyUrl(retailerKey: string): string | null {
  const r = RETAILERS[retailerKey];
  if (!r || (r.platform ?? "shopify") !== "shopify") return null;
  return STORES_WITH_POLICY.has(retailerKey) ? `${r.base}/policies/shipping-policy` : null;
}
