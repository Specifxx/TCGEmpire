// THE PICTURES ON THE SIGN-IN PANEL (owner, 2026-12-25: "I hate the block on the left where it's just one solid color … more graphic and
// artistic … a lighter color, even in dark mode, more friendly, welcoming"). One drawn scene per benefit, in the site's own tints (the
// --join-* values in globals.css). Our own drawings: no outside art, no logos, no invented prices. Decoration only, so hidden from readers.
export type JoinScene = "gift" | "alert" | "binder" | "deal" | "pass";

/** The shared gradients, drawn once for all the scenes. */
export function JoinDefs() {
  return (
    <svg aria-hidden width="0" height="0" className="join-defs">
      <defs>
        <linearGradient id="jn-foil" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--join-a)" />
          <stop offset=".45" stopColor="var(--join-b)" />
          <stop offset="1" stopColor="var(--join-c)" />
        </linearGradient>
        <linearGradient id="jn-foil2" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--join-c)" />
          <stop offset=".5" stopColor="var(--join-d)" />
          <stop offset="1" stopColor="var(--join-a)" />
        </linearGradient>
        <linearGradient id="jn-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--join-b)" />
          <stop offset="1" stopColor="var(--join-d)" />
        </linearGradient>
        <linearGradient id="jn-paper" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#eceff6" />
        </linearGradient>
        <linearGradient id="jn-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe9a8" />
          <stop offset=".5" stopColor="#f6c04d" />
          <stop offset="1" stopColor="#d9932a" />
        </linearGradient>
        <linearGradient id="jn-shine" x1="0" y1="0" x2="1" y2="1">
          <stop offset=".3" stopColor="#fff" stopOpacity="0" />
          <stop offset=".48" stopColor="#fff" stopOpacity=".6" />
          <stop offset=".62" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="jn-floor">
          <stop offset="0" stopColor="#1c2140" stopOpacity=".3" />
          <stop offset="1" stopColor="#1c2140" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}

const T = ({ x, y, r = 0, s = 1, f = 0, children }: { x: number; y: number; r?: number; s?: number; f?: number; children: React.ReactNode }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <g className={f ? `join-float join-float-${f}` : undefined}>{children}</g>
  </g>
);

/** A trading card, drawn around its middle: 96 by 134. */
function Card({ sky = "jn-sky", foil = "jn-foil", sun = 0 }: { sky?: string; foil?: string; sun?: number }) {
  return (
    <g className="join-lift">
      <rect x="-48" y="-67" width="96" height="134" rx="9" fill="#fff" />
      <rect x="-43" y="-62" width="86" height="124" rx="6" fill={`url(#${foil})`} />
      <rect x="-37" y="-46" width="74" height="60" rx="3" fill={`url(#${sky})`} />
      <circle cx={-14 + sun} cy="-24" r="11" fill="#fff" opacity=".85" />
      <path d="M-37 2 -16 -18 -2 -4 14 -24 37 0V11a3 3 0 0 1-3 3h-68a3 3 0 0 1-3-3Z" fill="var(--join-ink)" opacity=".5" />
      <path d="M-37 8 -20 -4 0 8 20 -6 37 6v5a3 3 0 0 1-3 3h-68a3 3 0 0 1-3-3Z" fill="var(--join-ink)" opacity=".62" />
      <rect x="-37" y="-57" width="44" height="6" rx="3" fill="#fff" opacity=".9" />
      <circle cx="33" cy="-54" r="4" fill="#fff" opacity=".9" />
      <rect x="-37" y="20" width="74" height="35" rx="3" fill="#fff" opacity=".82" />
      <path d="M-31 29h60M-31 37h52M-31 45h34" stroke="var(--join-ink)" strokeOpacity=".28" strokeWidth="3" strokeLinecap="round" />
      <rect x="-48" y="-67" width="96" height="134" rx="9" fill="url(#jn-shine)" />
    </g>
  );
}

/** A sealed box seen from a corner, standing on y = 0. */
function Box({ front = "jn-foil", star = true }: { front?: string; star?: boolean }) {
  return (
    <g className="join-lift">
      <path d="M-62 -84 22 -100 22 0 -62 -8Z" fill={`url(#${front})`} />
      <path d="M22 -100 62 -82 62 -10 22 0Z" fill={`url(#${front})`} />
      <path d="M22 -100 62 -82 62 -10 22 0Z" fill="var(--join-ink)" opacity=".34" />
      <path d="M-62 -84 -20 -100 62 -82 22 -100Z" fill="#fff" opacity=".7" />
      <path d="M-62 -84 -22 -98 62 -82 22 -66Z" fill="#fff" opacity=".0" />
      <path d="M-62 -66 22 -80 22 -72 -62 -59Z" fill="#fff" opacity=".85" />
      <path d="M22 -80 62 -65 62 -58 22 -72Z" fill="#fff" opacity=".55" />
      {star && <path d="m-20 -52 5.600 11 12.200 1.200-8.900 8.300 2.300 11.900-11.200-5.500-11.100 6.500 1.800-12.200-9-7.600 12.300-2.500Z" fill="#fff" opacity=".95" />}
      <path d="M-62 -84 22 -100 22 0 -62 -8Z" fill="url(#jn-shine)" />
    </g>
  );
}

/** A price tag on its string: an arrow that points down, never a number. */
function Tag() {
  return (
    <g className="join-lift">
      <path d="M0 -44C-9 -34 -4 -26 0 -19" fill="none" stroke="var(--join-ink)" strokeOpacity=".5" strokeWidth="2" strokeLinecap="round" />
      <path d="M-16 -16 0 -28 16 -16V25a6 6 0 0 1-6 6h-20a6 6 0 0 1-6-6Z" fill="url(#jn-gold)" />
      <circle cx="0" cy="-15" r="3.600" fill="#fff" />
      <path d="M0 -3v19m-7 -7 7 7 7-7" fill="none" stroke="#4a2f05" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

const Spark = ({ x, y, s = 1, gold = false }: { x: number; y: number; s?: number; gold?: boolean }) => (
  <path className="join-spark" transform={`translate(${x} ${y}) scale(${s})`} d="M0 -10C1.500 -2.500 2.500 -1.500 10 0 2.500 1.500 1.500 2.500 0 10-1.500 2.500-2.500 1.500-10 0-2.500-1.500-1.500-2.500 0-10Z" fill={gold ? "url(#jn-gold)" : "#fff"} />
);
const Floor = ({ w = 150 }: { w?: number }) => <ellipse cx="210" cy="222" rx={w} ry="15" fill="url(#jn-floor)" />;

function Ribbon() {
  return (
    <g>
      <path d="M-28 -90.500 -12 -93.500V-3.200L-28 -4.800Z" fill="#fff" opacity=".92" />
      <path d="M-20 -94C-44 -128 -66 -112 -50 -98-42 -92 -28 -92 -20 -94Zm0 0C-8 -130 24 -122 12 -104 6 -96 -8 -92 -20 -94Z" fill="#fff" />
      <path d="M-20 -94C-38 -112 -52 -108 -45 -101M-20 -94C-10 -114 8 -114 5 -105" fill="none" stroke="var(--join-a)" strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

export function JoinArt({ scene, photo }: { scene: JoinScene; photo?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 420 240" className="join-art">
      {scene === "gift" && (
        <>
          <Floor />
          <T x={112} y={138} r={-16} f={2}><Card foil="jn-foil2" /></T>
          <T x={310} y={134} r={15} f={3}><Card sun={24} /></T>
          {photo ? (
            <T x={210} y={128} r={-2} f={1}>
              <g className="join-lift">
                <rect x="-68" y="-92" width="136" height="180" rx="14" fill="#fff" />
                <image href={photo} x="-56" y="-80" width="112" height="156" preserveAspectRatio="xMidYMid meet" />
                <path d="M34 -92h14l20 20v14Z" fill="url(#jn-gold)" />
              </g>
            </T>
          ) : (
            <T x={212} y={218} s={1.35}><Box /><Ribbon /></T>
          )}
          <Spark x={64} y={48} s={1.300} gold /><Spark x={352} y={40} s={1.600} /><Spark x={252} y={24} gold /><Spark x={150} y={34} s={0.800} />
        </>
      )}
      {scene === "alert" && (
        <>
          <Floor />
          <path d="M22 66C70 40 92 96 138 84S196 60 232 112 292 128 326 166 372 184 398 180" fill="none" stroke="#fff" strokeWidth="11" strokeLinecap="round" opacity=".7" />
          <path d="M22 66C70 40 92 96 138 84S196 60 232 112 292 128 326 166 372 184 398 180" fill="none" stroke="url(#jn-foil)" strokeWidth="5" strokeLinecap="round" />
          <T x={128} y={218} s={1.250}><Box /></T>
          <T x={184} y={128} r={10} s={0.950} f={2}><Tag /></T>
          <T x={308} y={100} r={-5} f={1}>
            <g className="join-lift">
              <rect x="-58" y="-37" width="116" height="78" rx="10" fill="url(#jn-paper)" />
              <path d="M-54 -31 0 10 54 -31" fill="none" stroke="var(--join-ink)" strokeOpacity=".3" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
              <path d="M-54 36 -16 0M54 36 16 0" stroke="var(--join-ink)" strokeOpacity=".16" strokeWidth="4" strokeLinecap="round" />
            </g>
            <g transform="translate(54 -38)">
              <circle r="24" fill="url(#jn-gold)" />
              <path d="M-9 6.500c3-3 2-6 2.500-9.500a6.500 6.500 0 0 1 13 0C7 .500 6 3.500 9 6.500ZM-3 10.500a3.200 3.200 0 0 0 6 0" fill="#4a2f05" stroke="#4a2f05" strokeWidth="1.500" strokeLinejoin="round" />
            </g>
          </T>
          <Spark x={246} y={44} s={1.300} /><Spark x={44} y={124} gold /><Spark x={388} y={140} s={1.200} gold />
        </>
      )}
      {scene === "binder" && (
        <>
          <Floor w={180} />
          <g className="join-bars" opacity=".9">
            {[34, 52, 46, 74, 92, 118].map((h, i) => <rect key={i} x={262 + i * 24} y={216 - h} width="15" height={h} rx="5" fill="url(#jn-foil)" opacity={0.45 + i * 0.1} />)}
          </g>
          <T x={92} y={146} r={-22} f={3}><Card foil="jn-foil2" sun={20} /></T>
          <T x={146} y={128} r={-8} f={2}><Card /></T>
          <T x={206} y={126} r={7} f={1}><Card foil="jn-foil2" sun={10} /></T>
          <T x={262} y={142} r={20} f={2}><Card sun={26} /></T>
          <Spark x={64} y={46} s={1.200} /><Spark x={330} y={58} s={1.500} gold /><Spark x={236} y={30} />
        </>
      )}
      {scene === "deal" && (
        <>
          <Floor w={185} />
          <T x={98} y={220} s={1.050}><Box front="jn-foil2" /></T>
          <T x={318} y={220} s={1.050}><Box front="jn-foil2" /></T>
          <T x={208} y={222} s={1.450}><Box /></T>
          <T x={282} y={92} r={12} f={1}><Tag /></T>
          <T x={136} y={128} r={-10} s={0.800} f={2}><Tag /></T>
          <T x={364} y={140} r={8} s={0.750} f={3}><Tag /></T>
          <Spark x={62} y={70} s={1.300} gold /><Spark x={340} y={44} s={1.400} /><Spark x={150} y={34} />
        </>
      )}
      {scene === "pass" && (
        <>
          <Floor w={170} />
          <T x={92} y={140} r={-16} f={2}><Card foil="jn-foil2" /></T>
          <T x={330} y={136} r={15} f={3}><Card sun={22} /></T>
          <T x={210} y={130} r={-4} f={1}>
            <g className="join-lift">
              <rect x="-94" y="-58" width="188" height="118" rx="15" fill="url(#jn-foil)" />
              <rect x="-94" y="-58" width="188" height="118" rx="15" fill="url(#jn-shine)" />
              <circle cx="-54" cy="-10" r="24" fill="#fff" />
              <circle cx="-54" cy="-17" r="8" fill="var(--join-ink)" opacity=".7" />
              <path d="M-69 5a15 12 0 0 1 30 0" fill="var(--join-ink)" opacity=".7" />
              <path d="M-16 -22h82M-16 -4h56" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
              <path d="M-76 38h152" stroke="#fff" strokeOpacity=".55" strokeWidth="6" strokeLinecap="round" strokeDasharray="1 13" />
            </g>
            <g transform="translate(88 -52)">
              <circle r="21" fill="url(#jn-gold)" />
              <path d="m-9 0 6 7L9 -6" fill="none" stroke="#4a2f05" strokeWidth="4.500" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </T>
          <Spark x={54} y={44} s={1.200} gold /><Spark x={366} y={42} s={1.300} /><Spark x={178} y={34} />
        </>
      )}
    </svg>
  );
}

/** Layered ribbons of colour behind the words. */
export function JoinHills() {
  return (
    <svg aria-hidden viewBox="0 0 500 300" preserveAspectRatio="none" className="join-hills">
      <path d="M0 96C90 20 170 34 262 92S420 150 500 60V300H0Z" fill="var(--join-h1)" />
      <path d="M0 160C110 96 190 182 300 148S440 96 500 142V300H0Z" fill="var(--join-h2)" />
      <path d="M0 232C80 196 180 214 280 232S430 222 500 186V300H0Z" fill="var(--join-h3)" />
    </svg>
  );
}

export function JoinDots({ n, i, set }: { n: number; i: number; set: (k: number) => void }) {
  return (
    <div className="join-dots">
      {Array.from({ length: n }, (_, k) => (
        <button key={k} type="button" aria-label={`Show slide ${k + 1} of ${n}`} aria-current={k === i} onClick={() => set(k)}><span /></button>
      ))}
    </div>
  );
}
