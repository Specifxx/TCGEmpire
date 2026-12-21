import { AdvertiseForms } from "./AdvertiseForms";
import { AD_SITES, AUDIENCE_AS_OF, SCOPES, TIERS, TIER_INFO, adSite, audience, faq, packagesOn, roundDown, scopesFor, usd, type AdSiteKey } from "@/lib/sister-ads/packages";

// THE "ADVERTISE WITH US" PAGE (owner, 2026-12-07), one self-contained block: its own small
// stylesheet (currentColor and one accent, so it sits in any site's light or dark theme) and
// no site component, so the same file runs in every card site's repo. Server-rendered: every
// number, package, price and answer is in the HTML for search engines and AI answers.
// Never a link to another of our sites here (one footer link per page is the rule).

const CSS = `
.adv{max-width:60rem;margin:0 auto;line-height:1.55}
/* :where() so a site's own page-title class, where it has one, sets the h1. */
:where(.adv) h1{font-size:clamp(1.7rem,4vw,2.4rem);font-weight:800;line-height:1.15;margin:.3rem 0 .6rem}
.adv h2{font-size:1.35rem;font-weight:800;margin:2.4rem 0 .6rem}
.adv h3{font-size:1.02rem;font-weight:700;margin:0 0 .25rem}
.adv p{margin:.5rem 0}
.adv .adv-kicker{font-size:.75rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--adv-accent)}
.adv .adv-lead{font-size:1.05rem;opacity:.85;max-width:44rem}
.adv .adv-muted{opacity:.7;font-size:.85rem}
.adv .adv-grid{display:grid;gap:.75rem;grid-template-columns:repeat(auto-fit,minmax(13rem,1fr));margin:.8rem 0}
.adv .adv-card{border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:.8rem;padding:1rem}
.adv .adv-card.adv-top{border-color:var(--adv-accent)}
.adv .adv-stat{font-size:1.6rem;font-weight:800;font-variant-numeric:tabular-nums}
.adv ul{margin:.4rem 0;padding-left:1.1rem;list-style:disc}
.adv ol{margin:.4rem 0;padding-left:1.2rem;list-style:decimal}
.adv li{margin:.2rem 0}
.adv .adv-scroll{overflow-x:auto}
.adv table{width:100%;border-collapse:collapse;font-size:.92rem;min-width:30rem}
.adv th,.adv td{padding:.55rem .6rem;border-bottom:1px solid color-mix(in srgb,currentColor 15%,transparent);text-align:right;font-variant-numeric:tabular-nums}
.adv th:first-child,.adv td:first-child{text-align:left}
.adv .adv-cta{display:flex;flex-wrap:wrap;gap:.6rem;margin-top:1rem}
.adv .adv-btn{display:inline-block;background:var(--adv-accent);color:#fff;font-weight:700;border:0;border-radius:.6rem;padding:.65rem 1.1rem;cursor:pointer;text-decoration:none}
.adv .adv-btn[disabled]{opacity:.6;cursor:default}
.adv .adv-ghost{display:inline-block;border:1px solid color-mix(in srgb,currentColor 30%,transparent);border-radius:.6rem;padding:.6rem 1.05rem;font-weight:600;text-decoration:none;color:inherit}
.adv .adv-tag{display:inline-block;font-size:.65rem;font-weight:700;border:1px solid color-mix(in srgb,currentColor 35%,transparent);border-radius:.3rem;padding:0 .3rem;opacity:.75;vertical-align:middle}
.adv .adv-form{border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:.8rem;padding:1rem;max-width:38rem}
.adv .adv-form label{display:block;font-size:.85rem;font-weight:600;margin:.7rem 0 0}
.adv .adv-form input:not([type=checkbox]),.adv .adv-form select,.adv .adv-form textarea{display:block;width:100%;margin-top:.25rem;padding:.55rem .6rem;border:1px solid color-mix(in srgb,currentColor 30%,transparent);border-radius:.5rem;background:transparent;color:inherit;font:inherit;font-weight:400}
.adv .adv-form select option{color:#111;background:#fff}
.adv .adv-row{display:grid;gap:.75rem;grid-template-columns:1fr 1fr}
.adv .adv-check{display:flex;gap:.5rem;align-items:flex-start;font-weight:400}
.adv .adv-tabs{display:flex;gap:.4rem;margin-bottom:.4rem}
.adv .adv-tabs button{border:1px solid color-mix(in srgb,currentColor 30%,transparent);background:transparent;color:inherit;border-radius:.5rem;padding:.4rem .8rem;font-weight:600;cursor:pointer}
.adv .adv-tabs button[aria-selected=true]{border-color:var(--adv-accent);color:var(--adv-accent)}
.adv .adv-price{margin-top:.7rem}
.adv .adv-form .adv-btn{margin-top:1rem}
.adv .adv-small{font-size:.8rem;opacity:.7}
.adv .adv-note{border-left:3px solid var(--adv-accent);padding:.4rem .7rem;margin:0 0 .8rem;font-weight:600}
.adv .adv-error{color:#dc2626;font-weight:600;font-size:.9rem}
.adv .adv-hp{position:absolute;left:-9999px;width:1px;height:1px;opacity:0}
`;

export function AdvertiseKit({ site: siteKey, accent, contactEmail, api = "https://riftcompare.com", hub = false, origin }: { site: AdSiteKey; /** The site's canonical origin when it differs from the list's (a www host). */ origin?: string; accent?: string; contactEmail: string; api?: string; hub?: boolean }) {
  const site = adSite(siteKey)!;
  const priced = packagesOn();
  const scopes = hub ? SCOPES : scopesFor(siteKey);
  const all = audience(SCOPES.find((s) => s.key === "all9")!);
  const asOf = new Date(`${AUDIENCE_AS_OF}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const questions = faq(site.name, priced);
  const home = (origin ?? site.url).replace(/\/+$/, "");
  const pageUrl = `${home}/advertise`;

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: questions.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })),
    },
    {
      "@context": "https://schema.org",
      "@type": "Service",
      name: `Advertising on ${site.name}`,
      serviceType: "Online advertising for trading card game shops and brands",
      url: pageUrl,
      provider: { "@type": "Organization", name: site.name, url: home },
      audience: { "@type": "Audience", audienceType: "Trading card game collectors and players comparing prices before buying" },
      areaServed: ["US", "GB", "CA", "AU", "NZ", "EU"],
      ...(priced
        ? {
            offers: scopes.flatMap((s) =>
              TIERS.map((t) => ({ "@type": "Offer", name: `${TIER_INFO[t].name}: ${s.name}, four weeks`, price: (s.price[t] / 100).toFixed(2), priceCurrency: "USD", url: pageUrl })),
            ),
          }
        : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: site.name, item: home },
        { "@type": "ListItem", position: 2, name: "Advertise", item: pageUrl },
      ],
    },
  ];

  return (
    <div className="adv" style={{ ["--adv-accent" as string]: accent ?? site.accent }}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <p className="adv-kicker">Advertise with us</p>
      <h1 className="page-title">{hub ? `Advertise on ${site.name} and ${AD_SITES.length - 1} more trading card game sites` : `Advertise on ${site.name}`}</h1>
      <p className="adv-lead">
        Put your shop, product or event in front of people who are comparing {site.game} prices and are ready to buy. {site.name} had about{" "}
        <strong>{roundDown(site.pageViews)} page views</strong> and sent <strong>{roundDown(site.buyClicks)} clicks to stores</strong> in the last 30 days.
        Fixed prices, three packages, paid by card through Stripe.
      </p>
      <div className="adv-cta">
        <a href="#packages" className="adv-btn">{priced ? "See packages and prices" : "See the packages"}</a>
        <a href="#book" className="adv-ghost">{priced ? "Book or ask a question" : "Ask for the rate card"}</a>
      </div>

      <h2 id="audience">Who you reach</h2>
      <div className="adv-grid">
        <div className="adv-card"><div className="adv-stat">{roundDown(site.visits)}</div><p>visits to {site.name} in 30 days</p></div>
        <div className="adv-card"><div className="adv-stat">{roundDown(site.pageViews)}</div><p>page views in 30 days</p></div>
        <div className="adv-card"><div className="adv-stat">{roundDown(site.buyClicks)}</div><p>clicks through to a store in 30 days</p></div>
      </div>
      <p>
        {site.name} is one of {AD_SITES.length} price comparison sites for trading card games run by the same team: {AD_SITES.map((s) => s.name).join(", ")}.
        Together they had about {roundDown(all.visits)} visits, {roundDown(all.pageViews)} page views and {roundDown(all.buyClicks)} clicks through to stores in 30 days.
        Visitors are collectors and players in the United States, the United Kingdom, Canada, Australia, New Zealand and Europe, and they arrive to buy:
        every page compares what one product costs at each store.
      </p>
      <p className="adv-muted">Figures are for the 30 days to {asOf}, from Vercel Web Analytics, rounded down. A visit is one person on one day.</p>
      {hub && (
        <div className="adv-scroll">
          <table>
            <thead><tr><th>Site</th><th>What it compares</th><th>Visits</th><th>Page views</th><th>Clicks to stores</th></tr></thead>
            <tbody>
              {AD_SITES.map((s) => (
                <tr key={s.key}><td>{s.name}</td><td style={{ textAlign: "left" }}>{s.game}</td><td>{roundDown(s.visits)}</td><td>{roundDown(s.pageViews)}</td><td>{roundDown(s.buyClicks)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 id="formats">Ad formats and where they show</h2>
      <p>
        There is one simple format: your picture, a title, an optional line of text and price, and a link to any page you choose. It is drawn in the
        site&apos;s own style with a small <span className="adv-tag">Ad</span> label. The package decides where it appears.
      </p>
      <div className="adv-grid">
        {TIERS.map((t) => (
          <div key={t} className={`adv-card${t === "gold" ? " adv-top" : ""}`}>
            <h3>{TIER_INFO[t].name}</h3>
            <p>{TIER_INFO[t].line}</p>
            <ul>{TIER_INFO[t].placements.map((p) => <li key={p}>{p}</li>)}</ul>
            <p className="adv-muted">{TIER_INFO[t].share}</p>
          </div>
        ))}
      </div>

      <h2 id="packages">{priced ? "Packages and prices" : "Packages"}</h2>
      {priced ? (
        <>
          <p>Prices are in US dollars for four weeks, set by how many people use each site. No auction, one fixed price and no automatic renewal.</p>
          <div className="adv-scroll">
            <table>
              <thead><tr><th>Where your ad runs</th><th>Page views in 30 days</th>{TIERS.map((t) => <th key={t}>{TIER_INFO[t].name}</th>)}</tr></thead>
              <tbody>
                {scopes.map((s) => (
                  <tr key={s.key}><td>{s.name}</td><td>{roundDown(audience(s).pageViews)}</td>{TIERS.map((t) => <td key={t}>{usd(s.price[t])}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="adv-muted">Want one listing for a week instead? A single featured listing is US$19 a week. Ask below.</p>
        </>
      ) : (
        <p>Each package is a fixed price for four weeks, set by how many people use each site. Send the form below and we reply with the rate card within two working days.</p>
      )}

      <h2 id="how">How it works</h2>
      <ol>
        <li><strong>Choose a package</strong> and send us your picture, title and link. You pay by card on Stripe; the card is only held.</li>
        <li><strong>We review it</strong>, usually within two days. Approved: your card is charged and you get the dates by email. Not approved: the hold is released and you pay nothing.</li>
        <li><strong>It runs for four weeks</strong> and comes down by itself. Book again whenever you like; nothing renews on its own.</li>
      </ol>

      <h2 id="rules">Rules every ad follows</h2>
      <ul>
        <li>Every ad carries an Ad label. Members and visitors see the same ads.</li>
        <li>An ad never appears among the price rows, is never the best price or a deal, and never changes the order of stores. Stores are sorted by price for everyone.</li>
        <li>We accept card shops, online stores, marketplaces, grading and accessory brands, events, apps and tools for collectors.</li>
        <li>We decline counterfeits, scams, adult material, gambling, anything illegal and anything that could harm a visitor.</li>
      </ul>

      <h2 id="questions">Questions companies ask</h2>
      {questions.map((x) => (
        <div key={x.q} style={{ marginTop: "1rem" }}>
          <h3>{x.q}</h3>
          <p>{x.a}</p>
        </div>
      ))}

      <h2 id="book">{priced ? "Book a package or ask a question" : "Ask for the rate card"}</h2>
      <AdvertiseForms api={api} scopes={scopes} priced={priced} contactEmail={contactEmail} />
      <p className="adv-muted" style={{ marginTop: "1rem" }}>
        Prefer email? Write to <a href={`mailto:${contactEmail}`} style={{ textDecoration: "underline" }}>{contactEmail}</a>.
      </p>
    </div>
  );
}
