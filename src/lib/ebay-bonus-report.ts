import { pick, reportDay } from "@/lib/earnings/core";
import { bonusMarkIn, type SaleRecord, type SaleStatus } from "@/lib/ebay-bonus";

// One row of eBay's Transaction Detail report, read for the purchase bonus (rules: lib/ebay-bonus.ts). Pure.

const text = (v: unknown) => String(v ?? "").trim();

/** The sale in a report row, or null when it carries no member's mark or can't be read with certainty. */
export function saleRecord(r: Record<string, unknown>): SaleRecord | null {
  const tag = text(pick(r, "CustomId", "SubId"));
  if (!bonusMarkIn(tag)) return null;
  const id = text(pick(r, "EpnTransactionId", "EbayCheckoutTransactionId"));
  const day = reportDay(pick(r, "EventDate", "TransactionDate"));
  const s = text(pick(r, "Status")).toLowerCase();
  const status: SaleStatus | null = /revers|cancel|return/.test(s) ? "reversed" : /approv/.test(s) ? "approved" : /pend/.test(s) ? "pending" : null;
  if (!id || !status || !day) return null;
  const q = text(pick(r, "Quantity"));
  // No readable quantity is never "nothing left": the status decides then.
  const quantity = q === "" || !Number.isFinite(Number(q)) ? 1 : Number(q);
  return { id, tag, day, updated: text(pick(r, "UpdateDate", "EventDate")), status, quantity };
}
