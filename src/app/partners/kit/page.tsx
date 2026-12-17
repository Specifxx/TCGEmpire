import type { Metadata } from "next";
import Link from "next/link";
import { pageAlternates } from "@/lib/seo";
import { PartnerKit } from "@/components/partners/PartnerKit";

// The partner kit (2026-12-17): ready links, a live price card, banners and disclosure lines.
export const revalidate = 86400;

export const metadata: Metadata = {
  title: "Partner Kit: Links, Banners and Live Price Cards",
  description: "Everything a partner needs to link to RiftCompare and our sister sites: ready-made links with your code, banners, live price cards and disclosure lines.",
  alternates: pageAlternates("/partners/kit"),
};

export default function PartnerKitPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <p className="text-sm font-bold uppercase tracking-wide text-brand-300">Partner kit</p>
      <h1 className="mt-1 text-3xl font-extrabold text-white">Links, banners and price cards</h1>
      <p className="mt-2 text-sm text-slate-400">
        Not a partner yet?{" "}
        <Link href="/partners#join" className="underline">
          Join free
        </Link>{" "}
        and you get your own code. Everything here is free to use under the{" "}
        <Link href="/partners/terms" className="underline">
          partner terms
        </Link>
        .
      </p>
      <div className="mt-6">
        <PartnerKit />
      </div>
    </main>
  );
}
