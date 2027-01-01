import { COUNTRY_LIST, type Country } from "@/lib/country";
import { msrpCents } from "@/lib/msrp";
import type { ReleaseAlertSource } from "@/lib/release-alerts";
import { LEGACY_SET_CODE, isBeforeLegacyRelease } from "@/lib/sets/legacy";
import { MsrpAlertSignup } from "./MsrpAlertSignup";

/**
 * Legacy's "email me when it is in stock at MSRP" as one slim row, where its readers land (owner, 2027-01-01; DECISIONS.md): the home page, the
 * card gallery, the pack opener and every Legacy post. Nobody had signed up in two weeks while it stood only on the pre-order page and the set
 * hub. Nothing from release day: those two pages keep it then. The visitor's market is picked in the browser, so a cached page stays one copy.
 */
export function LegacyAlertRow({ source, className }: { source: Extract<ReleaseAlertSource, "home" | "gallery" | "pack_sim" | "article_top">; className?: string }) {
  if (!isBeforeLegacyRelease()) return null;
  const boxMsrp = Object.fromEntries(COUNTRY_LIST.map(({ code }) => [code, msrpCents("Booster Box", code, LEGACY_SET_CODE)]).filter(([, v]) => v != null)) as Partial<Record<Country, number>>;
  return <MsrpAlertSignup slim setCode={LEGACY_SET_CODE} setName="Legacy" source={source} boxMsrp={boxMsrp} className={className} />;
}
