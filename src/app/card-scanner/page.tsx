import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { InlineAds } from "@/components/InlineAds";
import { ScannerPage } from "@/components/scanner/ScannerPage";
import { SCANNER } from "@/components/scanner/scanner-site";
import { pageAlternates, siteOpenGraph } from "@/lib/seo";
import { SITE_NAME } from "@/lib/site";

// The iPhone scanner app's own page (owner, 2027-01-02). The web scanner is /scan. Static: no session, no database. DECISIONS.md, 2027-01-02.
export const revalidate = 86400;

const TITLE = "Riftbound card scanner for iPhone";
const DESCRIPTION = "A free Riftbound card scanner: point your iPhone at a card and see today's shop price in your country, keep your collection and finish your sets. Coming to the App Store.";

export const metadata: Metadata = {
  title: { absolute: `${TITLE} | ${SITE_NAME}` },
  description: DESCRIPTION,
  alternates: pageAlternates("/card-scanner"),
  openGraph: siteOpenGraph({ title: TITLE, description: DESCRIPTION, url: "/card-scanner" }),
};

export default function CardScannerPage() {
  return (
    <>
      <Breadcrumbs trail={[{ name: "Card scanner", href: "/card-scanner" }]} />
      <ScannerPage s={SCANNER} ads={<InlineAds at="top" pageType="card-scanner" />} />
    </>
  );
}
