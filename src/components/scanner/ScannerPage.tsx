import { type CSSProperties, type ReactNode } from "react";
import { AppStoreBadge } from "@/components/AppStoreBadge";
import { StoryLink } from "@/components/home/story-site";
import { appStoreUrl } from "@/lib/app-store";
import { ScannerTour, type ScannerStep } from "./ScannerTour";
import "./scanner.css";

// The card scanner's page (owner, 2027-01-02: "can we have a page for our card scanners on each website and make it cool and scroll animations just
// like how https://dextcg.com/#pricing does it"; the kind of motion only, nothing of that site's). The same file on RiftCompare, DexCompare and MTG
// Compare; each site's words, cards and screens are in scanner-site.ts. The screens are the app's own. Until Apple has the app live (lib/app-store.ts)
// the page says it is coming and never offers a download. Static: no price is read here, and the ones on the screens carry their date.
export interface ScannerSite {
  /** "MTG Compare". */
  site: string;
  h1: string;
  lead: string;
  /** What can be used today, before the app is out. */
  now: { href: string; label: string };
  tour: string;
  steps: ScannerStep[];
  /** Real cards of the game, by TCGplayer id or a photo's address. */
  cards: { name: string; img: string }[];
  cardsTitle: string;
  cardsBody: string;
  free: string[];
  faq: [string, string][];
  /** The day of the prices on the screens. */
  screens: string;
  credit: string;
}

const Tick = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m5 12.5 4.5 4.5L19 7.5" pathLength={1} />
  </svg>
);

export function ScannerPage({ s, ads }: { s: ScannerSite; ads: ReactNode }) {
  const live = !!appStoreUrl();
  const half = Math.ceil(s.cards.length / 2);
  return (
    <div className="cs">
      <header className="cs-hero">
        <div className="cs-words">
          {!live && (
            <p className="cs-soon">
              <i aria-hidden="true" /> Coming to iPhone
            </p>
          )}
          <h1>{s.h1}</h1>
          <p className="cs-lead">{s.lead}</p>
          <div className="cs-act">
            <AppStoreBadge place="hero" className="-ml-3" />
            <StoryLink href={s.now.href} className="cs-now">
              {s.now.label} <span aria-hidden="true">→</span>
            </StoryLink>
          </div>
          <p className="cs-small">{live ? "Free. No account, no limit on scans." : "It will be free, with no account and no limit on scans. It is not in the App Store yet."}</p>
        </div>
        <div className="cs-show">
          <i className="cs-glow" aria-hidden="true" />
          <div className="cs-phone cs-lead-phone">
            <img src="/img/scanner/scan.webp" alt={s.steps[0].alt} width={508} height={1100} fetchPriority="high" data-on="" />
            <span className="cs-frame" aria-hidden="true">
              <i />
            </span>
          </div>
        </div>
      </header>
      {ads}
      <ScannerTour steps={s.steps} title={s.tour} />
      <section className="cs-cards" aria-labelledby="cs-cards-h">
        <h2 id="cs-cards-h">{s.cardsTitle}</h2>
        <p>{s.cardsBody}</p>
        <div className="cs-rows" aria-hidden="true">
          {[s.cards.slice(0, half), s.cards.slice(half)].map((row, i) => (
            <div key={i} className="cs-row">
              {[...row, ...row, ...row].map((c, j) => (
                <img key={j} src={c.img} alt={c.name} width={200} height={280} loading="lazy" decoding="async" />
              ))}
            </div>
          ))}
        </div>
      </section>
      <section className="cs-price" aria-labelledby="cs-price-h">
        <div className="cs-plan">
          <h2 id="cs-price-h">One price: free</h2>
          <p>Everything in the app, for everyone.</p>
          <ul>
            {s.free.map((f, i) => (
              <li key={f} style={{ "--i": i } as CSSProperties}>
                <Tick />
                {f}
              </li>
            ))}
          </ul>
        </div>
        <div className="cs-cut" aria-hidden="true">
          <div className="cs-phone">
            <img src="/img/scanner/card.webp" alt="One card in the app, with its price" width={508} height={1100} loading="lazy" decoding="async" data-on="" />
          </div>
        </div>
      </section>
      <section className="cs-faq" aria-labelledby="cs-faq-h">
        <h2 id="cs-faq-h">Questions</h2>
        {s.faq.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <p className="cs-credit">
        Screens from the {s.site} app before its release; their prices are from {s.screens}. {s.credit}
      </p>
    </div>
  );
}
