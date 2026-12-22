import { SponsorAds } from "@/components/advertise/SponsorAds";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import dynamic from "next/dynamic";
import localFont from "next/font/local";
import "./globals.css";
// The cart list's styles (components/cart): imported here, never from a component, so node tests can load them.
import "@/components/cart/cart.css";
import "@/components/cart/cart-drawer.css";
import { Navbar } from "@/components/Navbar";
import { PhoneDockAds } from "@/components/PhoneDockAds";
import { GutterAds } from "@/components/GutterAds";
import { SiteTakeover } from "@/components/SiteTakeover";
import { BottomNav } from "@/components/BottomNav";
import { THEME_BOOT_SCRIPT } from "@/lib/theme-shared";
import { CHRISTMAS_FESTIVE_LAYER, SEASON_BOOT_SCRIPT } from "@/lib/season";
import { F1_BOOT_SCRIPT } from "@/lib/fold-test-boot";
import { TG1_BOOT_SCRIPT } from "@/lib/tcg-glow-boot";
import { QV0_BOOT_SCRIPT } from "@/lib/qv-holdout-boot";
import { HB1_BOOT_SCRIPT } from "@/lib/home-box-boot";
import { CB1_BOOT_SCRIPT } from "@/lib/card-box-boot";
import { BB1_BOOT_SCRIPT } from "@/lib/browse-box-boot";
import { DFN1_BOOT_SCRIPT } from "@/lib/deal-finder-name-boot";
import { DealFinderNameTracker } from "@/components/DealFinderNameTracker";
import { BxTracker } from "@/components/BxTracker";
import { BX_BOOT_SCRIPT } from "@/lib/bx-boot";
import { IMG_FALLBACK_SCRIPT } from "@/lib/img-fallback";
import { AD_FREE_BOOT_SCRIPT, MOBILE_AD_INTENTS_SCRIPT, MOBILE_NO_VIGNETTE_SCRIPT } from "@/lib/ad-free-boot";
import { NewsletterSignup } from "@/components/NewsletterSignup";
import { QuickViewProvider } from "@/components/QuickView";
import { SealedQuickViewProvider } from "@/components/SealedQuickView";
import { CommandLauncherProvider } from "@/components/CommandLauncher";
import { MegaMenuProvider } from "@/components/MegaMenuProvider";
import { WatchlistDrawerProvider } from "@/components/WatchlistDrawerProvider";
import { CountryProvider } from "@/components/CountryProvider";
import { PremiumProvider } from "@/components/PremiumProvider";
import { PremiumDialogProvider } from "@/components/PremiumDialog";
import { DEFAULT_COUNTRY } from "@/lib/country";
import { DiscordCta } from "@/components/DiscordCta";
import { BOTTOM_NAV, CONTACT_EMAIL, DISCORD_URL, FACEBOOK_URL, INSTAGRAM_URL, SITE_NAME, SITE_URL, X_URL } from "@/lib/site";
import { IMPACT_SITE_VERIFICATION, IMPACT_SITE_VERIFICATION_2 } from "@/lib/affiliate";
import { FooterNav } from "@/components/FooterNav";
import { enabledProviders } from "@/lib/oauth";
import { AdSenseLoader } from "@/components/AdSenseLoader";
import { ConsentDefaults } from "@/components/ConsentDefaults";
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { GAPageViewTracker } from "@/components/GAPageViewTracker";
import { SignupWelcome } from "@/components/SignupWelcome";
import { FeedbackLink } from "@/components/FeedbackLink";
import { FeedbackAsk } from "@/components/FeedbackAsk";
import { HolidayStrip } from "@/components/HolidayStrip";
import { AndroidBetaStrip } from "@/components/AndroidBetaStrip";
import { GoogleAnalyticsUser } from "@/components/GoogleAnalyticsUser";
import { ConsentGatedAnalytics } from "@/components/ConsentGatedAnalytics";
import { AiReferralTracker } from "@/components/AiReferralTracker";
import { ShareArrival } from "@/components/ShareArrival";
import { PrivacySettingsLink } from "@/components/PrivacySettingsLink";
import { ADSENSE_CLIENT_ID, ADSENSE_CONFIGURED, ADSENSE_SERVING } from "@/lib/adsense";
import NextTopLoader from "nextjs-toploader";
import { ReturnBeacon } from "@/components/ReturnBeacon";
import { VisitSignals } from "@/components/VisitSignals";
import { EbayBtnArm } from "@/components/EbayBtnArm";

// Not needed for the initial paint or SEO: the alert modal only opens in
// response to a PriceWatchButton click. ssr:false + dynamic import keeps it out
// of the JS the browser has to parse/execute before first paint.
//
// There is NO signed-out sign-up slider any more (removed 2026-09-30, DECISIONS.md
// "The sign-up slider is gone: sign-up prompts live in the page"). Signed-out
// visitors meet InlineSignupPrompt inside the pages where an account helps with
// what they are doing; nothing mounted here asks them to sign up.
const PriceAlertModal = dynamic(() => import("@/components/PriceAlertModal").then((m) => m.PriceAlertModal), {
  ssr: false,
});
// Retention nudge: offer monthly Premium subscribers a one-click switch to annual.
// ssr:false and self-gated to premium/monthly users — renders nothing for everyone
// else.
// The feedback panel. No floating button since 2026-10-27: it opens from the
// footer's FeedbackLink. ssr:false because it renders nothing until then.
const FeedbackWidget = dynamic(() => import("@/components/FeedbackWidget").then((m) => m.FeedbackWidget), {
  ssr: false,
});
// "Rate RiftCompare" (2026-10-26): client-only, opens after a few pages
// (lib/rate-prompt.ts), so it has nothing to render on the server.
// The "Rate us" row at the end of every page (client-decided: hidden for raters).
const RateUsStrip = dynamic(() => import("@/components/RateUsStrip").then((m) => m.RateUsStrip), {
  ssr: false,
});
// The giveaway's one corner card while it is open (owner, 2026-11-22; lib/giveaway-prompt.ts): browser-only.
const GiveawayPrompt = dynamic(() => import("@/components/giveaway/GiveawayPrompt").then((m) => m.GiveawayPrompt), { ssr: false });
// Real footer ad content — kept SSR'd (ssr: true, the default) for the same
// reason the rest of the site's ad units are: an AdSense reviewer or crawler
// fetching raw HTML must still see it. Only the JS is split out of the
// initial hydration bundle.
const InlineAdsZone = dynamic(() => import("@/components/InlineAdsZone").then((m) => m.InlineAdsZone));
// Both render nothing on the web (NativeShell no-ops outside the Capacitor
// native app; ReferralCapture is a pure side-effect that writes a cookie) —
// ssr:false costs nothing content-wise and keeps their JS out of the bundle
// every browser visitor has to parse before hydration.
const NativeShell = dynamic(() => import("@/components/NativeShell").then((m) => m.NativeShell), { ssr: false });
const ReferralCapture = dynamic(() => import("@/components/ReferralCapture").then((m) => m.ReferralCapture), {
  ssr: false,
});

// Emulates the official Riftbound site's typographic DNA (a Roman titling serif
// for every heading over a clean sans for body/UI) using free, properly-licensed
// fonts. Riot's actual "Beaufort for LoL" (headings) and "TT Norms Premium Compact"
// (body) are licensed typefaces — there is no legitimate self-hosted or
// hotlinked @font-face source for them on a third-party site, so this uses
// look-alikes instead:
//   Headings — Cinzel: Roman capitals with small-cap lowercase, the closest free
//     analog to Beaufort's titling (2026-10-16 rebrand; it replaced Fraunces).
//   Body/UI  — Inter: a clean, highly legible grotesque.
// Exposed as CSS vars wired into Tailwind. display: "swap" — the brand fonts
// ALWAYS render (consistent on every load) rather than "optional" which silently
// keeps the system fallback whenever the font misses the ~100ms first-paint
// window. adjustFontFallback (next/font default) size-matches the fallback so the
// swap-in causes negligible layout shift.
// SELF-HOSTED (2026-11-05): these were next/font/google until the 09:45 AEDT
// production build died in next/font ("Cannot read properties of null (reading
// '1')"): the loader fetches each family's CSS from fonts.googleapis.com at
// build time and crashes when the response is not the @font-face list it
// expects. A gated site that builds once a day cannot have its one build
// depend on a third-party fetch, so the latin woff2 files Google served (the
// same variable fonts, same unicode range) live in src/app/fonts/ and load
// through next/font/local. Nothing changes for visitors: same families, same
// CSS variables, same display: swap and size-matched fallbacks.
const inter = localFont({
  src: "./fonts/Geist-Variable.woff2",
  weight: "100 900",
  variable: "--font-sans",
  display: "swap",
  adjustFontFallback: "Arial",
});
// Monospace for prices / tabular figures / tickers — the "market terminal" voice.
// preload: false (2026-09-21): next/font preloads every family as a HIGH-priority
// fetch in <head>, so three ~40KB font files were competing with the
// render-blocking CSS for the first 600ms of every page load. The mono face only
// dresses numbers — never the H1 that is the LCP on article pages — so it can
// arrive with the stylesheet and swap in; adjustFontFallback keeps the widths
// matched, so the swap does not move anything. Inter (body) and Cinzel (the
// H1) stay preloaded.
const jetbrainsMono = localFont({
  src: "./fonts/GeistMono-Variable.woff2",
  weight: "100 900",
  variable: "--font-mono",
  display: "swap",
  preload: false,
  adjustFontFallback: "Arial",
});
// Headings: Geist since the 2026-11-27 design v2 ("Ledger"; the Cinzel titling serif before it). The const names
// stay so the preload rules and tests that name them still read; the files are Geist and Geist Mono (OFL, fonts/Geist-OFL.txt).
const cinzel = localFont({
  src: "./fonts/Geist-Variable.woff2",
  weight: "100 900",
  variable: "--font-display",
  display: "swap",
  adjustFontFallback: "Arial",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "RiftCompare — Riftbound Price Comparison Engine & Card Database",
    template: "%s — RiftCompare",
  },
  description:
    "Compare Riftbound card prices across stores in the US, Australia, the UK, Singapore, Canada and the EU, plus eBay — cheapest first, in your currency.",
  applicationName: SITE_NAME,
  // NO `keywords` meta. Google has ignored it since 2009 and Bing treats stuffing
  // it as a negative signal; it only ever advertised our target terms to
  // competitors. Removed site-wide rather than per-page because it was declared
  // here and inherited everywhere.
  alternates: {
    // NO site-wide canonical here: it propagates to every page that doesn't set
    // its own, telling Google those pages are duplicates of the homepage (GSC:
    // "Alternate page with proper canonical tag"). Each indexable page declares
    // its own canonical; the home page sets "/" in app/page.tsx.
    // RSS + JSON Feed auto-discovery for feed readers, agents and auto-posting services.
    types: { "application/rss+xml": "/feed.xml", "application/feed+json": "/feed.json" },
    // x-default baseline: markets are cookie-driven on ONE URL set (not URL-
    // segmented), so we declare the canonical home as the global default rather
    // than fabricating per-locale hreflang variants.
    languages: { "x-default": SITE_URL },
  },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    url: SITE_URL,
    title: "RiftCompare — Riftbound Price Comparison Engine & Card Database",
    description:
      "Compare Riftbound card and sealed prices across stores in six markets, then find the cheapest delivered basket with shipping measured at each store's checkout.",
  },
  twitter: { card: "summary_large_image" },
  // Opt into large image thumbnails + full text snippets in Google/Bing results
  // (Search-Essentials best practice). Per-page noindex still overrides this.
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  // Search engine site verification. Google's "HTML tag" method verifies a
  // URL-prefix property INSTANTLY (no DNS propagation wait) — the token below is
  // served in <head> on every page. Override per-deploy via env if needed.
  //
  // Bing Webmaster Tools uses the same "meta tag" method, keyed `msvalidate.01`
  // — Next's `verification.other` emits it as a second <meta name="..."> next to
  // Google's. UNLIKE Google's, there is no real token to fall back to here: this
  // repo has never had one, so — deliberately, unlike GOOGLE_SITE_VERIFICATION
  // above — nothing renders until BING_SITE_VERIFICATION is set in the deploy
  // env. A fabricated placeholder would just fail Bing's verification check
  // silently; omitting the tag entirely until a real token exists is the
  // correct failure mode.
  //
  // STILL UNSET AS OF 2026-09-17, and the live site therefore serves no
  // msvalidate.01 tag at all (checked against production HTML).
  // /BingSiteAuth.xml 404s too, so unless the property was verified by a Search
  // Console import or by DNS, it is not verified in Bing Webmaster Tools by any
  // route this repo provides. Setting BING_SITE_VERIFICATION in the Vercel
  // production env is the whole fix; the code path is already here.
  //
  // THIS COMMENT USED TO ASSERT that "Bing + DuckDuckGo + Brave (Bing-indexed)
  // are ~45% of this site's search referrals". That number is UNSOURCED: it
  // appears nowhere in DECISIONS.md or docs/, no commit message derives it, and
  // this repo has never held a single measured Bing figure. It is kept here as a
  // HYPOTHESIS rather than deleted, because if it is true then Bing matters far
  // more than its ~3-4% search share suggests and verifying this property is
  // urgent rather than tidy. Two things can check it: GA4's referral breakdown
  // (GAPageViewTracker already records the external referrer), and
  // .github/workflows/bing-coverage.yml once BING_API_KEY exists. Do not cite it
  // as fact until one of those has run.
  verification: {
    google:
      process.env.GOOGLE_SITE_VERIFICATION ??
      "fPFxAkXOBeYdNPNbNGo-ZItApU0457uWVkbPkfzzzXs",
    ...(process.env.BING_SITE_VERIFICATION ? { other: { "msvalidate.01": process.env.BING_SITE_VERIFICATION } } : {}),
  },
};

// Brand chrome colour for the browser UI / installed-PWA theme (matches the
// site's ink-950 background). Paired with the web manifest (app/manifest.ts).
export const viewport: Viewport = { themeColor: "#05161f" };

const orgJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#org`,
      name: SITE_NAME,
      alternateName: ["Rift Compare", "RiftCompare.com"],
      url: SITE_URL,
      logo: `${SITE_URL}/icon-512.png`,
      // The site's founder, who builds and runs it (owner, 2026-09-26). The same
      // node /authors/bill and /about describe, by @id, so bylines, the about
      // page and this organisation resolve to one person.
      founder: { "@type": "Person", "@id": `${SITE_URL}/authors/bill#author`, name: "Bill", url: `${SITE_URL}/authors/bill` },
      // Linked profiles — entity signals tying the org to its community presence.
      // ADD real profile URLs here as they exist (YouTube, Reddit) and a Wikidata
      // item once created; each `sameAs` strengthens entity disambiguation for AI
      // answer engines (Gemini/Perplexity) where brand signals outweigh links.
      sameAs: [DISCORD_URL, INSTAGRAM_URL, X_URL, FACEBOOK_URL],
      // What this entity is authoritative about — helps NER map "RiftCompare" to the
      // specific TCG-pricing entity rather than a generic term.
      knowsAbout: [
        "Riftbound",
        "Riftbound: League of Legends TCG",
        "Riftbound price comparison",
        "Trading card game prices",
        "Trading card price comparison",
        "Trading card shipping costs",
        "The RiftCompare Index",
        "Sealed trading card products",
      ],
      // Markets served (drives regional entity understanding without per-locale URLs).
      // ORDER MATCHES COUNTRY_LIST (lib/country.ts) — United States first, because
      // DEFAULT_COUNTRY is "US": that's the market Googlebot's single crawled/
      // cached render actually shows, so it should lead here too. This used to
      // lead with Australia, a leftover from when DEFAULT_COUNTRY itself was "AU"
      // (see the history note on card/[id]/page.tsx) — never revisited after the
      // default market changed. Also added the EU market, missing entirely since
      // its 2026-08-23 launch (six markets in the ARTICLES/COUNTRY_LIST sense, but
      // this array still said five).
      areaServed: [
        { "@type": "Country", name: "United States" },
        { "@type": "Country", name: "Australia" },
        { "@type": "Country", name: "United Kingdom" },
        { "@type": "Country", name: "Singapore" },
        { "@type": "Country", name: "Canada" },
        { "@type": "Country", name: "European Union" },
      ],
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: CONTACT_EMAIL,
        availableLanguage: "English",
      },
      description:
        "RiftCompare is a Riftbound price comparison engine: it compares live Riftbound: League of Legends TCG single-card and sealed-product prices across stores in the United States, Australia, the United Kingdom, Singapore, Canada and the EU, shows delivered cost, prices whole card lists at the cheapest delivered total using shipping measured at each store's checkout, and is home of the RiftCompare Index.",
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      alternateName: ["Rift Compare", "RiftCompare.com"],
      // What the site IS, in the words people search it with ("compare
      // riftbound card prices", "riftbound price comparison"). The homepage's
      // WebApplication node (app/page.tsx, @id /#app) spells out the features.
      description:
        "Riftbound price comparison: compare live prices for Riftbound single cards and sealed products across stores and eBay in six markets, cheapest first, with delivered cost shown where the store publishes its postage.",
      inLanguage: "en",
      publisher: { "@id": `${SITE_URL}/#org` },
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/browse?q={search_term_string}` },
        "query-input": "required name=search_term_string",
      },
    },
  ],
};

// CRITICAL FOR CACHING: this layout must never read cookies()/headers()
// (directly or via getCountry()/getCurrentUser()). A dynamic-API read in the
// root layout opts EVERY route into per-request rendering, silently disabling
// all page-level `revalidate` exports. Market, session and Premium status are
// resolved client-side instead (CountryProvider reconciles from
// document.cookie + /api/geo; NavUser/PremiumProvider fetch /api/me).
export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Neutral lang="en": one cookie-switched URL serves all three English markets
  // (AU/US/UK), so a single market tag like en-AU would mislabel the others.
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} ${cinzel.variable}`}
      // Christmas festive layer's off switch (lib/season.ts): the hairline and accents key on it.
      data-xmas-layer={CHRISTMAS_FESTIVE_LAYER ? "" : undefined}
      // The theme and season boot scripts below stamp data-theme / data-season
      // on this element before React hydrates; React must not report that as a
      // mismatch.
      suppressHydrationWarning
    >
      <head>
        {/* Address-bar search: lets a browser add this site as a search engine (lib/opensearch.ts). */}
        <link rel="search" type="application/opensearchdescription+xml" title="RiftCompare" href="/opensearch.xml" />
        {/* Google Consent Mode v2 defaults — MUST be the first thing that runs, so
            the ad/measurement tags below never fire against an unset state. */}
        <ConsentDefaults />
        {/* Google Analytics 4. Mounted AFTER ConsentDefaults on purpose — Consent
            Mode only applies to hits queued behind its defaults, so the order of
            these two lines is load-bearing, not cosmetic. See the component
            header for why this is not Google's verbatim snippet. */}
        <GoogleAnalytics />
        {/* Fires GA4's page_view explicitly on every client-side route change —
            see the component header for why this replaced relying on GA4's
            Enhanced Measurement History-API auto-detection. */}
        <GAPageViewTracker />
        {/* GA4 User-ID. Renders nothing; sets an opaque per-account identifier once
            /api/me resolves and consent allows, and clears it on sign-out. Safe to
            mount in <head> — it is a client component with no markup, so it does
            not depend on being anywhere in particular. */}
        <GoogleAnalyticsUser />
        {/* Impact / TCGplayer affiliate site-ownership verification. Impact looks for
            the non-standard `value` attribute, so spread it past the meta typing. */}
        <meta {...({ name: "impact-site-verification", value: IMPACT_SITE_VERIFICATION } as any)} />
        <meta {...({ name: "impact-site-verification", value: IMPACT_SITE_VERIFICATION_2 } as any)} />
        {/* Google AdSense site-ownership verification. The id comes from
            NEXT_PUBLIC_ADSENSE_CLIENT_ID (see lib/adsense.ts) — it is NEVER a
            literal here again. A hardcoded, out-of-date id on this exact line,
            belonging to no account under review, is the fault that most likely
            voided the last two applications. See docs/adsense-remediation.md. */}
        {ADSENSE_CONFIGURED && <meta name="google-adsense-account" content={ADSENSE_CLIENT_ID} />}
        {/* A returning paid member: pause AdSense requests (Auto ads included)
            and hide the site's own placements before anything paints. Inline
            and BEFORE the loader, which is async and so cannot run first. The
            loader itself stays ungated. See lib/ad-free-boot.ts. */}
        <script dangerouslySetInnerHTML={{ __html: AD_FREE_BOOT_SCRIPT }} />
        {/* On a phone or tablet, a tapped link never triggers a full-screen
            vignette ad. Before the loader, so its listeners run first. */}
        <script dangerouslySetInnerHTML={{ __html: MOBILE_NO_VIGNETTE_SCRIPT }} />
        {/* The AdSense loader: ownership verification + Auto ads + the EEA/UK/CH
            consent message, on every page, ungated. See the component header. */}
        <AdSenseLoader />
        {/* Journey by Mediavine is NOT here: since 2026-10-26 it loads only on
            blog and guide articles (components/MediavineLoader.tsx). */}
        {/* Ad/consent origins — shaving a round-trip off the loader and the
            consent message. Only while AdSense serves. */}
        {ADSENSE_SERVING && <link rel="preconnect" href="https://pagead2.googlesyndication.com" crossOrigin="" />}
        {ADSENSE_SERVING && <link rel="preconnect" href="https://fundingchoicesmessages.google.com" crossOrigin="" />}
        {/* Warm up the image CDN connection so card thumbnails start loading sooner. */}
        <link rel="preconnect" href="https://cdn.riftscribe.gg" crossOrigin="" />
        <link rel="dns-prefetch" href="https://cdn.riftscribe.gg" />
        {/* Light/dark theme — same pattern, same reason: decided from the
            `theme` cookie before first paint (dark unless the visitor chose
            light), so the page never flashes the wrong palette. Generated in
            src/lib/theme-shared.ts. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        {/* Seasonal theme (Halloween until 31 October): data-season on <html>
            from the visitor's own date, before first paint. lib/season.ts. */}
        <script dangerouslySetInnerHTML={{ __html: SEASON_BOOT_SCRIPT }} />
        {/* f1, the store fold A/B (lib/fold-test.ts, 18 Dec 2026 to 1 Jan 2027): data-f1 on <html> before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: F1_BOOT_SCRIPT }} />
        {/* tg1, the TCGplayer row glow A/B (lib/tcg-glow.ts, 19 Dec 2026 to 2 Jan 2027): data-tg1 on <html> before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: TG1_BOOT_SCRIPT }} />
        {/* qv0, the quick view holdout (lib/qv-holdout-boot.ts, 29 Dec 2026 to 12 Jan 2027): data-qv0 on <html>. */}
        <script dangerouslySetInnerHTML={{ __html: QV0_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: HB1_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: CB1_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: BB1_BOOT_SCRIPT }} />
        {/* dfn1, the Deal Finder name A/B (lib/deal-finder-name-boot.ts, 19 Dec 2026 to 1 Jan 2027): data-dfn on <html>. */}
        <script dangerouslySetInnerHTML={{ __html: DFN1_BOOT_SCRIPT }} />
        {/* The boxes and cases programme's one holdout (lib/bx-boot.ts, 2026-12-18): <html data-bx> before the first paint. */}
        <script dangerouslySetInnerHTML={{ __html: BX_BOOT_SCRIPT }} />
        {/* A broken image retries once, then shows the site mark (lib/img-fallback.ts, UX review 2026-11-24). */}
        <script dangerouslySetInnerHTML={{ __html: IMG_FALLBACK_SCRIPT }} />
      </head>
      {/* suppressHydrationWarning: MOBILE_AD_INTENTS_SCRIPT below may add one
          class (google-anno-skip) before React hydrates. */}
      <body className="min-h-screen bg-ink-950" suppressHydrationWarning>
        {/* On a phone or tablet: no Google ad intents (tap-to-open ad words,
            the bottom ad-intent bar). First in <body>, since the class has to
            be on it. lib/ad-free-boot.ts. */}
        <script dangerouslySetInnerHTML={{ __html: MOBILE_AD_INTENTS_SCRIPT }} />
        {/* Skip link: lets keyboard/AT users bypass the navbar and jump straight
            to content. Visually hidden until focused (WCAG 2.4.1 Level A).
            focus:min-h-11 + flex/items-center: measured ~36px tall once
            focused (py-2 + text-sm alone) — short of this site's 44px mobile
            tap-target floor. Still keyboard-first in practice (Tab then
            Enter, not a touch tap), but there's no reason to leave a known,
            cheap-to-fix gap against the same floor everything else on the
            page now meets. */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:flex focus:min-h-11 focus:items-center focus:rounded-lg focus:bg-ink-900 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-brand-400 focus:ring-2 focus:ring-brand-400"
        >
          Skip to main content
        </a>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }} />
        {/* Route-change progress bar (owner decision: "progress bar + 150ms
            fade" for navigation feedback). nextjs-toploader has been a
            declared dependency since before this pass and was never mounted
            — this is the first thing that actually uses it. Brand green,
            2px, no spinner (the fade in template.tsx is the rest of the
            feedback). zIndex 200 matches the skip link's own z-[200] above —
            it must win over every overlay's backdrop, including a modal. */}
        <NextTopLoader color="#1ea65c" height={2} showSpinner={false} shadow={false} zIndex={200} />
        <PremiumProvider>
        <PremiumDialogProvider>
        <CountryProvider initial={DEFAULT_COUNTRY}>
          <QuickViewProvider providers={enabledProviders()}>
          <SealedQuickViewProvider>
            <CommandLauncherProvider>
              <MegaMenuProvider>
              <WatchlistDrawerProvider>
                <Navbar />
                {/* The phone dock (PhoneDockAds.tsx; owner, 2026-11-06): browser-only, narrow screens, after a scroll, never on a product page;
                    none for ad-free members. The side rails are gone (2026-11-13). */}
                <PhoneDockAds />
                {/* The phone bottom nav (BottomNav.tsx; owner, 2026-11-18): browser-only, phones only, behind BOTTOM_NAV in lib/site.ts. */}
                {BOTTOM_NAV !== "off" && <BottomNav mode={BOTTOM_NAV} />}
                {/* The eBay-button A/B (lib/ebay-btn.ts, 2026-11-19): sets <html data-ebaybtn> in the browser. */}
                <EbayBtnArm />
                {/* No announcement ribbon here any more — the homepage's Vendetta
                    block (right under the hero) carries the "it's here" message
                    with real prices instead of a repeating marquee claim. */}
                {/* ONE COLUMN, NO RAIL (owner, 2026-11-13; DECISIONS.md "Minimal redesign"): the pinned side rail is gone,
                    so nothing here reserves a left edge any more. The header's menu button opens the full index
                    (CinematicNavMenu) at every width, and the footer's site map carries every link in the HTML. */}
                <div className="relative">
                  {/* Black Friday, then Cyber Monday (lib/holiday-strip.ts): one server-rendered line, outside <main> so the
                      homepage's full-bleed hero (-mt-6) never slides over it. */}
                  <HolidayStrip />
                  {/* Android visitors only, first page of a visit, shown before paint by its inline script (AndroidBetaStrip.tsx). */}
                  <AndroidBetaStrip />
                  <main id="main-content" className="container-app min-h-[100svh] min-w-0 py-6">
                    {children}
                    {/* The two ad banners sit BELOW every page's own content (owner, 2026-11-19: "all the ads that can negatively
                        impact our indexing let's remove and have more strategically placed ads"), on pages that do not place them
                        themselves; policy and trust pages carry none. Client country context, so the layout stays cacheable. */}
                    <InlineAdsZone />
                    {/* "Rate us" at the end of every page's content: in the
                        page, never a pop-up; gone once this browser rated. */}
                    <RateUsStrip />
                  </main>
                  {/* The gutter column (owner, 2026-11-25): a labelled TCGplayer column in the empty right side of a wide window (1440px+). */}
                  <GutterAds />
                </div>
                {/* The takeover pop-up (owner, 2026-12-16): browser only, never Premium (SiteTakeover.tsx, lib/takeover-kit.ts). */}
                <SiteTakeover />
                <PriceAlertModal providers={enabledProviders()} />
                {/* No uninvited Premium or sign-up prompt anywhere (owner, 2026-11-03:
                    "get rid of all the sliders regarding the premium and the
                    signups. People can do it if they want to"): the corner
                    Premium slider went 2026-10-25, the header's Pricing callout
                    (PricingNudge) and the monthly→annual corner card
                    (AnnualSwitchNudge) on 2026-11-03. The annual switch is still
                    offered on /premium and the account page. */}

                {/* Converts the OAuth callback's one-time ?welcome= param into
                    the sign_up analytics event, then strips it from the URL.
                    Renders nothing. */}
                <SignupWelcome />
                {/* Feedback panel: opened only by the footer's "Rate & review" link. Never auto-opens, no floating button. */}
                <FeedbackWidget />
                {/* The corner rating card (RateUsPrompt) is off (owner, 2026-11-27: "the feedback pop-up on Rift Compare can be
                    taken down … we already have enough feedback"). Ratings still come from the footer link and the
                    "Rate us" strip at the end of a page, both in the page and opened only when asked. */}
                {/* The giveaway card shares the rating card's one-interruption-a-visit slot (lib/giveaway-prompt.ts). */}
                <GiveawayPrompt />
                {/* A fixed bottom tab bar USED TO BE here (<BottomTabBar />).
                    Removed outright: three successive attempts to keep a fixed
                    bottom bar pinned on a phone all failed (see
                    components/HeaderMenuButton.tsx for the list), and the
                    navigation it carried is now the header's own menu button —
                    which cannot have that class of bug, because the TOP edge of
                    the layout viewport does not move when browser chrome
                    collapses. --bottombar-h and --chrome-lift went with it. */}
              </WatchlistDrawerProvider>
              </MegaMenuProvider>
            </CommandLauncherProvider>
          </SealedQuickViewProvider>
          </QuickViewProvider>
        </CountryProvider>
        {/* Advertisers' box (owner, 2026-12-07): approved company ads, drawn in the browser; nothing while there are none. */}
        <SponsorAds site="rift" api="" sealedIsProduct />
        <footer className="border-t border-ink-800 py-8 text-center text-xs text-slate-500">
        <div className="container-app">
          {/* "Was this page useful?" (owner, 2026-11-18: more feedback). One inline line, never a pop-up. */}
          <div className="mb-6 flex justify-center text-left text-sm text-slate-300"><FeedbackAsk email={CONTACT_EMAIL} /></div>
          <NewsletterSignup siteName="RiftCompare" />
          <DiscordCta className="mx-auto mb-6 max-w-2xl" />
          {/* Site-map — surfaced here so every page links to every feature even
              now that no rail lists them (and on a phone, where none ever did). 4 columns
              on desktop, collapsible accordions on mobile — see FooterNav /
              nav-groups.ts's FOOTER_GROUPS for the re-bucketing. */}
          <FooterNav />
          {/* The share band ("Find RiftCompare useful? Send it to someone…", five buttons on every page) left the
              footer on 2026-11-13 (owner: "cull the features that we show"). Sharing stays where it is asked for:
              per article (ArticleShare) and per card (ShareButton). */}
          {/* NO "·" SEPARATORS (2026-09-23): items are separated by the row's
              own gap. The eleven "·" spans wrapped independently of their
              links, so on phones lines ended "Privacy policy ·" or
              "Methodology ·", one read "· Facebook · Privacy settings ·", it
              happened at 640 and 1440 too, and screen readers announced each
              one as "middle dot". sm:gap-x-6 keeps the desktop rhythm. */}
          {/* THE ROW THAT IS ALWAYS VISIBLE (2026-09-26, "Blog and tools,
              joined up" in DECISIONS.md). The site map above is closed on "/"
              and on phones, so until now a homepage visitor or anyone on a
              phone saw no Home, Blog, Guides or Tools link down here at all.
              The owner's brief names them, with About us, the editorial policy
              and methodology, privacy and terms, so all of them sit here in
              the order a reader scans: where to go, who we are, the small
              print. ~1 KB of anchors, against ~26 KB for a second copy of the
              site map (DECISIONS.md, "Card pages slimmed: one footer site
              map", 2026-09-25). */}
          <div className="mb-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm sm:gap-x-6">
            <Link href="/" className="tap-link text-slate-300 hover:text-brand-400">Home</Link>
            <Link href="/blog" className="tap-link text-slate-300 hover:text-brand-400">Blog</Link>
            <Link href="/guides" className="tap-link text-slate-300 hover:text-brand-400">Guides</Link>
            <Link href="/tools" className="tap-link text-slate-300 hover:text-brand-400">Tools</Link>
            {/* Creators (2026-11-13): /creators is hideInFooter in the site map and was linked on every page by the
                rail and by the home hero's badge. Both went with the minimal redesign, so its one server-rendered
                link is here. */}
            <Link href="/creators" className="tap-link text-slate-300 hover:text-brand-400">Creators</Link>
            {/* Android beta sign-up (2026-11-18): Play needs 12 testers for 14 days before launch. */}
            <Link href="/android" prefetch={false} className="tap-link text-slate-300 hover:text-brand-400">Android app (beta)</Link>
            <Link href="/about" className="tap-link text-slate-300 hover:text-brand-400">About us</Link>
            <Link href="/editorial-policy" className="tap-link text-slate-300 hover:text-brand-400">Editorial policy</Link>
            <Link href="/methodology" className="tap-link text-slate-300 hover:text-brand-400">Methodology</Link>
            <Link href="/authors" className="tap-link text-slate-300 hover:text-brand-400">Who writes this</Link>
            <Link href="/contact" className="tap-link text-slate-300 hover:text-brand-400">Contact</Link>
            {/* Suggest a store (owner, 2026-12-04: "make sure suggest a store is visible"). */}
            <Link href="/stores/suggest" prefetch={false} className="tap-link text-slate-300 hover:text-brand-400">Suggest a store</Link>
            {/* Advertise with us (owner, 2026-12-07): the companies' page, one server-rendered link on every page. */}
            <Link href="/advertise" prefetch={false} className="tap-link text-slate-300 hover:text-brand-400">Advertise</Link>
            <Link href="/feedback" className="tap-link text-slate-300 hover:text-brand-400">Send feedback</Link>
            <FeedbackLink className="tap-link text-slate-300 hover:text-brand-400" />
            <Link href="/privacy" className="tap-link text-slate-300 hover:text-brand-400">Privacy policy</Link>
            <Link href="/terms" className="tap-link text-slate-300 hover:text-brand-400">Terms of service</Link>
            {/* Discord was header-only (see Navbar.tsx) plus the Organization
                JSON-LD's sameAs below — the homepage-redesign brief's footer
                table explicitly lists it as something the footer itself must
                show, so it gets a real row here too. A plain external <a>
                (not FooterNav/NAV_GROUPS): NAV_GROUPS also feeds the ⌘K
                command launcher, whose keyboard-select path calls Next's
                router.push(href) — built for internal routes, not an
                external https:// URL — so adding it there risked a broken
                launcher entry for the sake of one footer link. This row
                already carries other plain external links (RiftboundStocks.com
                below, the mailto: link) with the same pattern. */}
            <a
              href={DISCORD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="tap-link text-slate-300 hover:text-[#5865F2]"
            >
              Discord
            </a>
            {/* Same plain-external-link pattern as Discord above — official
                social profiles, also listed in the Organization JSON-LD's
                sameAs for entity-disambiguation SEO (see orgJsonLd below). */}
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="tap-link text-slate-300 hover:text-[#E1306C]"
            >
              Instagram
            </a>
            <a
              href={X_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="tap-link text-slate-300 hover:text-white"
            >
              X
            </a>
            <a
              href={FACEBOOK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="tap-link text-slate-300 hover:text-[#1877F2]"
            >
              Facebook
            </a>
            {/* Re-opens Google's consent message (EEA/UK/CH only — renders
                nothing where no message applies). Required for a published
                GDPR message: consent has to be revocable. */}
            <PrivacySettingsLink />
            <a href={`mailto:${CONTACT_EMAIL}`} className="tap-link text-gold hover:underline">{CONTACT_EMAIL}</a>
          </div>
          {/* 2026-11-08 (DECISIONS.md "One Our sites page instead of footer cross-links"): the card-game
              sisters named on every page were thousands of site-wide links between our own sites, the pattern
              Google's link-spam policy warns about. Two internal links now: the other-games hub and /our-sites,
              which lists every sister once by name. */}
          <nav aria-label="Compare other TCGs" className="mb-2">
            <Link href="/tcg-price-comparison" className="tap-link font-semibold text-slate-300 hover:text-brand-400">Other card games</Link>
            {" · "}
            <Link href="/our-sites" className="tap-link font-semibold text-brand-400 hover:underline">Our other price comparison sites</Link>
          </nav>
          {/* Cross-promotion: our other Riftbound side project. Cheeky on purpose —
              per owner request 2026-08-13. */}
          <p className="mb-2">
            Yes, we know Riftbound cards aren&apos;t literally stocks. Try telling
            that to{" "}
            {/* tap-link: measured ~15px tall on mobile (a plain inline <a>,
                min-height doesn't apply without a flex/inline-flex display) —
                same fix as this row's other plain external links above. */}
            <a
              href="https://riftboundstocks.com"
              target="_blank"
              rel="noopener noreferrer"
              className="tap-link font-semibold text-brand-400 hover:underline"
            >
              RiftboundStocks.com
            </a>
            , our other site, where we track them like the market&apos;s open anyway.
          </p>
          <p>
            RiftCompare · Riftbound card database &amp; price comparison for
            Australia, the US, the UK, Singapore, Canada and the EU. Prices are sourced from public store listings and may be out
            of date — always confirm on the retailer&apos;s site.
          </p>
          <p>RiftCompare is not affiliated with Riot Games, eBay, TCGplayer or Amazon.</p>
          <p>This product uses TCGplayer data but is not endorsed or certified by TCGplayer.</p>
          {/* Riot's Legal Jibber Jabber policy requires this EXACT notice, displayed
              conspicuously, for any fan project using Riot-owned assets (card art,
              names, the Riftbound marks). Keep the wording verbatim — it's what
              licenses our use of the art, and it's the attribution an ad-network or
              IP reviewer looks for. https://www.riotgames.com/en/legal */}
          <p>
            RiftCompare was created under Riot Games&apos; &ldquo;Legal Jibber Jabber&rdquo;
            policy using assets owned by Riot Games. Riot Games does not endorse or
            sponsor this project.
          </p>
          {/* Amazon Associates (Operating Agreement "Dos and Don'ts", owner 2026-11-02): the
              programme's statement and Amazon's trademark notice, on every page. */}
          <p className="mt-2">
            As an Amazon Associate, RiftCompare earns from qualifying purchases. Amazon and the Amazon logo
            are trademarks of Amazon.com, Inc. or its affiliates.
          </p>
          <p className="mt-2">&copy; {new Date().getFullYear()} {SITE_NAME}. All rights reserved.</p>
        </div>
        </footer>
        {/* Detects the Capacitor native runtime and shows native AdMob ads, styles
            the status bar and wires the Android back button. No-op on the web. */}
        <NativeShell />
        {/* Stashes an inbound ?ref=<userId> into a cookie for referral credit. */}
        <ReferralCapture />
        {/* Vercel Analytics, held until the same consent signal
            the ad tags use resolves (Consent Mode v2 defaults everything denied).
            Outside the consent message's scope this mounts after a short grace
            period, so non-EEA measurement is unaffected. */}
        <ConsentGatedAnalytics />
        <AiReferralTracker />
        <ShareArrival />
        </PremiumDialogProvider>
        </PremiumProvider>
        <ReturnBeacon />
        <VisitSignals products={["card", "sealed"]} />
        <DealFinderNameTracker />
        <BxTracker />
      </body>
    </html>
  );
}
