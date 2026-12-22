import { redirect } from "next/navigation";

// The analytics page is the Visitors view of the earnings dashboard since 2026-12-22 (owner: "fold the analytics into the
// earnings dashboard"). Old links and bookmarks land there; that page holds the admin gate.
export default function AnalyticsPage({ searchParams }: { searchParams: { key?: string } }) {
  redirect(`/admin/earnings?${new URLSearchParams({ ...(searchParams.key ? { key: String(searchParams.key) } : {}), view: "visitors" })}`);
}
