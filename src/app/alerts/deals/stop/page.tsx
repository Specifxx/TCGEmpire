import type { Metadata } from "next";
import { DealAlertStop } from "@/components/DealAlertBox";

export const metadata: Metadata = {
  title: "Stop deal alerts",
  robots: { index: false },
  referrer: "no-referrer",
};

export default function DealAlertStopPage({ searchParams }: { searchParams: { t?: string } }) {
  const token = typeof searchParams.t === "string" ? searchParams.t : "";
  return (
    <div className="mx-auto max-w-md py-10">
      <DealAlertStop token={token} />
    </div>
  );
}
