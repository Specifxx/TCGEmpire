import type { CSSProperties } from "react";
import { RegionBoard } from "./RegionBoard";
import { boxingCount, boxingMoney, boxingPct, boxingRegions, boxingRows, LIVE_FROM, REGION_FLAG, REGION_NAME, REGION_SHORT, type BoxingItem, type BoxingRegion } from "./types";

// The Boxing Day landing page (owner, 2026-12-26: "a very nice, very cool page, very understandable, and very artistic and graphic … and
// the link thumbnail should also mention Boxing Day"). A poster first: the day's name, and real boxes rising out of an open one, the same
// picture as the link's (/bd26/share.jpg). Then one board a region: today's cheapest shop beside the lowest price of Black Friday weekend.
// Every region is in the HTML; RegionBoard shows the visitor's. Nothing is converted, and no price is called a sale. Styles: boxing.css.

export interface BoxingLandingProps {
  /** What the page is about: "Pokémon". */
  game: string;
  items: readonly BoxingItem[];
  /** The photos in the poster, the middle one first, then outwards. */
  poster: readonly number[];
  href: (item: BoxingItem, region: BoxingRegion) => string;
  /** The poster's three lights, "r g b": left, middle, right. */
  lights: readonly [string, string, string];
  /** A region's own list of today's deals, linked under its prices. */
  more?: (region: BoxingRegion) => { href: string; label: string } | null;
}

const photo = (id: number) => `/bd26/${id}.webp`;

export function BoxingLanding({ game, items, poster, href, lights, more }: BoxingLandingProps) {
  const regions = boxingRegions(items);
  const n = boxingCount(items);
  const live = Date.now() >= LIVE_FROM;
  const style = { "--l1": lights[0], "--l2": lights[1], "--l3": lights[2] } as CSSProperties;
  return (
    <RegionBoard have={regions} className="bxl">
      <header className="bxl-hero" style={style}>
        <div className="bxl-sky" aria-hidden="true" />
        <div className="bxl-rays" aria-hidden="true" />
        <div className="bxl-copy">
          <h1 className="bxl-title">
            <span className="bxl-over">{game} deals, 26 December 2026</span>
            <span className="bxl-day">Boxing Day</span>
          </h1>
          <p className="bxl-lead">
            Is it really cheaper than Black Friday? We checked {items.length} products in {regions.length} regions: <b>{n.down} of {n.all} prices are lower now.</b>
          </p>
          <div className="bxl-picks" role="group" aria-label="Pick your region">
            {regions.map((r) => (
              <button key={r} type="button" data-pick={r} data-go="" className="bxl-pick">
                <span aria-hidden="true">{REGION_FLAG[r]}</span> {REGION_SHORT[r]}
              </button>
            ))}
          </div>
        </div>
        <div className="bxl-art" aria-hidden="true">
          <BoxBack />
          {poster.map((id, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={id} src={photo(id)} alt={items.find((x) => x.id === id)?.name ?? game} className={`bxl-p bxl-p${i}`} decoding="async" />
          ))}
          <BoxFront />
        </div>
      </header>

      <section id="prices" className="bxl-board">
        <div className="bxl-in">
          <div className="bxl-tabs" role="group" aria-label="Region">
            {regions.map((r) => (
              <button key={r} type="button" data-pick={r} className="bxl-tab">
                <span aria-hidden="true">{REGION_FLAG[r]}</span> {REGION_SHORT[r]}
              </button>
            ))}
          </div>
          {regions.map((r) => {
            const rows = boxingRows(items, r);
            const down = rows.filter((x) => x.verdict === "down").length;
            return (
              <div key={r} className="bxl-region" data-region={r}>
                <h2 className="bxl-h2">
                  {REGION_NAME[r]}: {down ? <><em>{down} of {rows.length}</em> beat Black Friday</> : <>nothing beats Black Friday yet</>}
                </h2>
                <div className="bxl-grid">
                  {rows.map(({ item, price, verdict }) => (
                    <a key={item.slug} href={href(item, r)} className={`bxl-card bxl-${verdict}`}>
                      <span className="bxl-shot">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={photo(item.id)} alt={item.name} loading="lazy" decoding="async" />
                        {verdict === "down" && <span className="bxl-off">{boxingPct(price)}% lower</span>}
                      </span>
                      <span className="bxl-body">
                        {item.game && <span className="bxl-game">{item.game}</span>}
                        <span className="bxl-name">{item.name}</span>
                        <span className="bxl-price">{boxingMoney(r, price[0])}</span>
                        <span className="bxl-shop">{price[1] ? `at ${price[1]}` : "cheapest shop today"}</span>
                        <span className="bxl-bf">
                          {verdict === "new" && "No Black Friday price to compare"}
                          {verdict === "same" && "Same as Black Friday"}
                          {verdict === "down" && `Black Friday low: ${boxingMoney(r, price[2]!)}`}
                          {verdict === "up" && `Cheaper on Black Friday: ${boxingMoney(r, price[2]!)}`}
                        </span>
                        <span className="bxl-go">See every shop</span>
                      </span>
                    </a>
                  ))}
                </div>
                {more?.(r) && <p className="bxl-more"><a href={more(r)!.href}>{more(r)!.label}</a></p>}
              </div>
            );
          })}
          <p className="bxl-note">
            {live ? "The cheapest shop with stock, from our daily price reads." : "The cheapest shop with stock, read on the shops’ own pages on 26 December."} Black Friday means the lowest price we recorded that
            weekend. Prices are before shipping, in each shop’s own currency.
          </p>
        </div>
      </section>
    </RegionBoard>
  );
}

/** The open box: its inside and its back flaps, behind the products. */
function BoxBack() {
  return (
    <svg className="bxl-box" viewBox="0 0 1000 420" preserveAspectRatio="xMidYMax meet">
      <defs>
        <linearGradient id="bxIn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe9b0" /><stop offset=".45" stopColor="#f4b65c" /><stop offset="1" stopColor="#6b3a8c" /></linearGradient>
        <linearGradient id="bxFl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5b7cf0" /><stop offset="1" stopColor="#2a2f86" /></linearGradient>
        <linearGradient id="bxFr" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6f8bff" /><stop offset="1" stopColor="#2a2f86" /></linearGradient>
      </defs>
      <path d="M150 190 L230 96 L770 96 L850 190 Z" fill="url(#bxIn)" />
      <path d="M150 190 L230 96 L108 26 L8 118 Z" fill="url(#bxFl)" />
      <path d="M850 190 L770 96 L892 26 L992 118 Z" fill="url(#bxFr)" />
    </svg>
  );
}

/** Its front, over the products' feet: a lit face, a ribbon and the date. */
function BoxFront() {
  return (
    <svg className="bxl-box bxl-front" viewBox="0 0 1000 420" preserveAspectRatio="xMidYMax meet">
      <defs>
        <linearGradient id="bxA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5f7bff" /><stop offset=".5" stopColor="#4147c4" /><stop offset="1" stopColor="#2b2a7c" /></linearGradient>
        <linearGradient id="bxR" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#ffd67a" /><stop offset=".5" stopColor="#fff1c4" /><stop offset="1" stopColor="#f0a83c" /></linearGradient>
        <linearGradient id="bxS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".34" /><stop offset=".12" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      <path d="M150 190 H850 L826 420 H174 Z" fill="url(#bxA)" />
      <path d="M150 190 H850 L826 420 H174 Z" fill="url(#bxS)" />
      <path d="M150 190 H850 L880 246 H120 Z" fill="#7d93ff" fillOpacity=".55" />
      <path d="M452 190 H548 L545 420 H455 Z" fill="url(#bxR)" />
      <circle cx="500" cy="306" r="66" fill="#fffaf0" />
      <text x="500" y="318" textAnchor="middle" fontSize="54" fontWeight="800" fill="#26246e" className="bxl-num">26</text>
      <text x="500" y="344" textAnchor="middle" fontSize="19" fontWeight="700" letterSpacing="3" fill="#26246e" className="bxl-num">DEC</text>
    </svg>
  );
}
