// The boxes and cases programme's case line (W2, plan 2026-12-18; DECISIONS.md): one quiet line under a booster box's price
// list naming the same set's case at TCGplayer US, "Case of 6: US$X at TCGplayer (≈ US$Y a box) · Ad", or the case's name
// when its title states no count (lib/sealed-rank.ts caseCount: a count is never guessed). Server HTML, `bx-only` (the
// programme's 20% holdout never sees it) and shown from CASE_LINE_FROM only. US$ because TCGplayer sells in US$ only.
// OutboundLink tracks it (surface case_line, placement case-line, tier case); never the cheapest, never JSON-LD, an alert or a feed.
import { OutboundLink } from "@/components/OutboundLink";
import { caseMaths } from "@/lib/sealed-rank";
import { affiliateUrl } from "@/lib/affiliate";

export const CASE_LINE_FROM = "2027-01-02T00:00:00Z";

export function caseLineOn(now: number = Date.now()): boolean {
  return now >= Date.parse(CASE_LINE_FROM);
}

const usd = (c: number) => `US$${(c / 100).toFixed(2)}`;

export interface CaseLineInput {
  box: { priceCents: number | null };
  kase: { name: string; url: string; priceCents: number | null; inStock: boolean };
}

/** The line's words, or null without a TCGplayer URL and price for the case. Pure. */
export function caseLineText(i: CaseLineInput): { label: string; price: string; perBox: string | null } | null {
  if (!i.kase.url) return null;
  const m = caseMaths({ priceCents: i.box.priceCents }, { priceCents: i.kase.priceCents, title: i.kase.name });
  if (!m) return null;
  return { label: m.count ? `Case of ${m.count}` : i.kase.name, price: usd(m.casePriceCents), perBox: m.perBoxCents ? usd(m.perBoxCents) : null };
}

export function CaseLine({ input, now }: { input: CaseLineInput; now?: number }) {
  if (!caseLineOn(now)) return null;
  const t = caseLineText(input);
  if (!t) return null;
  return (
    <p className="bx-only mt-3 flex h-6 items-center gap-1 overflow-hidden whitespace-nowrap text-sm text-slate-200" data-ad="case-line" data-tier="case">
      <OutboundLink
        href={affiliateUrl(input.kase.url, "tcgplayer", "/sealed", { checkout: false })}
        retailer="tcgplayer"
        country="US"
        kind="sealed"
        pageType="sealed_page"
        surface="case_line"
        price={(input.kase.priceCents ?? 0) / 100}
        inStock={input.kase.inStock}
        className="min-w-0 truncate hover:underline"
      >
        <span className="font-semibold text-white">{t.label}</span>: {t.price} at TCGplayer{t.perBox ? <span className="text-slate-400"> (≈ {t.perBox} a box)</span> : null}
      </OutboundLink>
      <span className="ml-1 shrink-0 rounded bg-ink-700 px-1 text-[10px] font-medium uppercase text-slate-300">Ad</span>
    </p>
  );
}
