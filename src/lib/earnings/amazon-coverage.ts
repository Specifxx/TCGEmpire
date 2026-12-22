import { prisma } from "@/lib/db";
import { AMAZON_STORES, type AmazonStoreKey } from "./amazon";

/** How far each Amazon store's saved figures reach (its newest row is the coverage marker). One small grouped query. */
export async function amazonStoreCoverage(): Promise<{ key: AmazonStoreKey; label: string; from: string | null; to: string | null }[]> {
  const rows = await prisma.manualEarning.groupBy({ by: ["currency"], where: { source: "amazon" }, _max: { day: true }, _min: { day: true } }).catch(() => []);
  return AMAZON_STORES.map((st) => {
    const r = rows.find((x) => x.currency === st.currency);
    return { key: st.key, label: st.label, from: r?._min.day ?? null, to: r?._max.day ?? null };
  });
}
