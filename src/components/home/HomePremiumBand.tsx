import { COUNTRY_LIST } from "@/lib/country";
import { readGold } from "@/lib/gold-file";
import { previewOf, type ToolId } from "@/lib/gold-tools";
import { HomePremiumPeek } from "./HomePremiumPeek";

// The homepage's ONE Premium block (owner, 2026-12-02; since 2026-12-25 a look inside the Gold tools, the first rows readable and
// the rest behind a blur: components/plans/PremiumPeek.tsx). Prepared files only, no query. The props are kept for the page.
const SHOWN: ToolId[] = ["movers", "vanishing-stock", "price-gaps"];

export function HomePremiumBand(_props: { trialDays?: number; trialFeeCents?: number }) {
  const byMarket = Object.fromEntries(
    COUNTRY_LIST.flatMap((c) => {
      const f = readGold(c.code);
      // The drawn price line is left out: it would be most of the page weight for a decoration.
      return f ? [[c.code, SHOWN.map((id) => { const v = previewOf(id, f); return { id, view: { ...v, rows: v.rows.map(({ spark: _s, ...r }) => r) } }; })]] : [];
    }),
  );
  return <HomePremiumPeek byMarket={byMarket} />;
}
