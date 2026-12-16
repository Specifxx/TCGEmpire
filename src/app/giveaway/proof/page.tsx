import type { Metadata } from "next";
import { GiveawayProofForm } from "@/components/giveaway/GiveawayProofForm";

// /giveaway/proof#t=<token>: a winner's optional photo and honest review after their prize is posted (lib/giveaway-proof.ts). Static
// shell; the token stays in the fragment, so it never reaches a log or the CDN, and the form posts it to /api/giveaway/proof.
export const revalidate = 86400;
export const metadata: Metadata = { title: "Share your prize (optional)", robots: { index: false, follow: false } };

export default function GiveawayProofPage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <GiveawayProofForm />
    </main>
  );
}
