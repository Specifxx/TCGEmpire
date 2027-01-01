"use client";

import { useEffect, useState } from "react";
import { PlanPage } from "@/components/plans/PlanPage";
import { PREMIUM_NEXT_ANNUAL_AMOUNT, PREMIUM_NEXT_PRICE_AMOUNT, PREMIUM_RISE_CUTOVER_MS } from "@/lib/site";

const amount = (a: string) => Number(a.replace(/[^0-9.]/g, ""));

/** The plans on the stored page. The copy at the edge can be six hours old, so the browser checks the clock: from the moment the price
 *  rises (RISE_AT in lib/plans.ts, 1 March 2027 in Sydney) it shows the new price and drops the note, and never quotes one the checkout would not charge. */
export function VisitorPlans(props: Parameters<typeof PlanPage>[0]) {
  const [risen, setRisen] = useState(false);
  useEffect(() => setRisen(Date.now() >= PREMIUM_RISE_CUTOVER_MS), []);
  if (!risen) return <PlanPage {...props} />;
  return <PlanPage {...props} note={null} silver={{ month: amount(PREMIUM_NEXT_PRICE_AMOUNT), year: amount(PREMIUM_NEXT_ANNUAL_AMOUNT) }} />;
}
