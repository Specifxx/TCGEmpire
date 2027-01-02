import { InlineAds } from "@/components/InlineAds";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MarketSwitcher } from "@/components/MarketSwitcher";
import { ToolPage } from "@/components/plans/ToolPage";
import { COUNTRIES, DEFAULT_COUNTRY, type Country } from "@/lib/country";
import { getCountry } from "@/lib/get-country";
import { readGold } from "@/lib/gold-file";
import { previewOf } from "@/lib/gold-tools";
import { toolById } from "@/lib/plans";

// /premium/<tool>: the Gold and Diamond tools (owner, 2026-12-25; DECISIONS.md "Bronze, Silver, Gold, Diamond"). The page reads
// one prepared file and sends the first rows only; a member's browser loads the rest (ToolPage). Noindex: tools, not search pages.
export const dynamic = "force-dynamic";

type Props = { params: { tool: string }; searchParams: { market?: string } };

export function generateMetadata({ params }: Props): Metadata {
  const t = toolById(params.tool);
  if (!t) return {};
  return {
    title: { absolute: `${t.name}: ${t.line} | RiftCompare` },
    description: `${t.intro} From independent stores' daily prices.`,
    robots: { index: false, follow: true },
    alternates: { canonical: `/premium/${t.id}` },
  };
}

export default function GoldToolPage({ params, searchParams }: Props) {
  const t = toolById(params.tool);
  if (!t) notFound();
  const asked = (searchParams.market ?? getCountry()).toUpperCase();
  const market = (asked in COUNTRIES ? asked : DEFAULT_COUNTRY) as Country;
  const file = readGold(market);
  return (
    <ToolPage
      key={`${t.id}-${market}`}
      id={t.id}
      market={market}
      marketLabel={COUNTRIES[market].label}
      preview={file && previewOf(t.id, file)}
      through={file?.through ?? null}
      ad={<InlineAds at="top" pageType="premium-tool" className="mb-5" />}
      switcher={<MarketSwitcher value={market} basePath={`/premium/${t.id}`} label="Choose the market" />}
    />
  );
}
