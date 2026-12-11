import { starterGet, starterPost } from "@/lib/watch-starter-pages";

// The RiftCompare Watch button of the "Pick one to watch" email (lib/watch-starter.ts). GET shows a button; only the
// POST sets the watch. The sister sites' buttons go through /api/sister-alerts/confirm (their own rewrite).
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return starterGet(req);
}

export function POST(req: Request) {
  return starterPost(req, "rift");
}
