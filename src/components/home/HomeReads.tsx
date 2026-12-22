import { cardArtThumb, webArt } from "@/lib/card-image-url";
import Link from "next/link";
import { getArticles, type Article } from "@/lib/articles";
import { articlePhotos } from "@/lib/article-photo";
import { articleHref } from "@/lib/content/tool-guides";

// "Latest guides & news" — the writing, high on every home page (owner, 2026-12-20: guides and blogs are "our biggest lever to get
// visitors … I see a lot of sites putting it on the homepage … very easily accessible"; they "were the enabler" of the RiftCompare
// boom). From 28 Sep to 19 Oct the editorial band sat directly under the hero, the weeks Rift's Google clicks peaked; it then went to
// the very bottom, text-first with images only from md. This row brings the newest writing back to the first screens WITHOUT moving
// the products: it sits under the box shelf, before Top Deals.
//
// Six newest published articles (guides and posts together, newest first), each a card with its real product or card photo
// (lib/article-photo.ts: the owner's 2026-12-18 rule, never a drawn cover). One sideways-scrolling row at every width, like the box
// shelf above it, so it costs a phone one short band. ARTICLES is an in-memory constant: no DB read on an ISR page. Server-drawn,
// plain links, no prefetch. Each photo is OUT OF FLOW in a fixed-aspect box (tests/hero-image-fit.test.ts: an in-flow intrinsic
// width once zoomed the whole site out on phones). The editorial band at the bottom keeps the curated lists and the trust line.

const COUNT = 6;

function shortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** The newest published articles that have a real photo. */
export function homeReads(list: readonly Article[] = getArticles(), n = COUNT): { a: Article; photo: { src: string; alt: string } }[] {
  return list.flatMap((a) => {
    const photo = articlePhotos(a)[0];
    return photo ? [{ a, photo }] : [];
  }).slice(0, n);
}

export function HomeReads() {
  const reads = homeReads();
  if (reads.length < 2) return null;
  return (
    <section data-place="home-reads" aria-labelledby="home-reads-h" className="container-app">
      <div className="card-surface px-4 py-4">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="home-reads-h" className="text-lg font-bold text-white">
            Latest guides &amp; news
          </h2>
          <span className="flex shrink-0 gap-3 text-sm font-semibold">
            <Link href="/guides" prefetch={false} className="text-brand-400 hover:underline">
              Guides →
            </Link>
            <Link href="/blog" prefetch={false} className="text-brand-400 hover:underline">
              News →
            </Link>
          </span>
        </div>
        <ul className="flex gap-3 overflow-x-auto pb-2">
          {reads.map(({ a, photo }) => (
            <li key={a.slug} className="flex w-60 shrink-0 sm:w-64">
              <Link href={articleHref(a)} prefetch={false} className="group flex w-full flex-col overflow-hidden rounded-xl border border-ink-700 bg-ink-900/40">
                <span className="relative block aspect-[1.91/1] w-full overflow-hidden bg-ink-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cardArtThumb(webArt(photo.src), 480)}
                    alt={photo.alt}
                    width={600}
                    height={314}
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 h-full w-full object-contain p-2 transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </span>
                <span className="flex flex-1 flex-col p-3">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                    {a.category === "guide" ? "Guide" : "News"} · <time dateTime={a.updated ?? a.date}>{shortDate(a.updated ?? a.date)}</time>
                  </span>
                  <span className="mt-1 line-clamp-3 text-sm font-semibold leading-snug text-white group-hover:text-brand-400">{a.title}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
