import { prisma } from "@/lib/db";
import { entryCounts, type Giveaway, igHandle } from "@/lib/giveaway";
import { IG_REFUSED, IG_STEPS_KIND, type IgComment, type IgRead, igStepsUrl, igStepsUser, igVerdict, readIgComments } from "@/lib/giveaway-ig";

// Server half of the Instagram post's bonus (lib/giveaway-ig.ts). Called only from /api/cron/giveaway-instagram (the weekly job, which
// brings the post's comments) and /api/admin/giveaway (the weekly look at follows and likes). Instagram usernames are private here:
// they stay in GiveawayShare and OpsSnapshot, and the job's log prints counts only (the repository is public).

export const igReportKey = (giveaway: string) => `giveaway-ig:${giveaway}`;
export interface IgReport {
  at: string;
  comments: number;
  commenters: number;
  credited: number;
  waiting: IgRead["waiting"];
}

export interface IgSync {
  comments: number;
  commenters: number;
  added: number;
  back: number;
  gone: number;
  waiting: number;
}

/** Credit everyone whose comment tags a friend and names their entry. `comments` must be ALL of the post's comments. */
export async function syncIgSteps(g: Giveaway, all: IgComment[], opts: { dryRun?: boolean } = {}): Promise<IgSync> {
  // A drawn round's tickets are published: nothing may change them.
  if (await prisma.giveawayDraw.findFirst({ where: { giveaway: g.key }, select: { id: true } })) throw new Error("This giveaway has been drawn.");
  const comments = all.filter((c) => entryCounts(g, new Date(c.at)));
  const [entries, follows, rows] = await Promise.all([
    prisma.giveawayEntry.findMany({ where: { giveaway: g.key }, select: { userId: true }, take: 50_000 }),
    prisma.giveawayShare.findMany({ where: { giveaway: g.key, kind: "follow", status: { not: "refused" } }, select: { userId: true, url: true } }),
    prisma.giveawayShare.findMany({ where: { giveaway: g.key, kind: IG_STEPS_KIND }, select: { id: true, userId: true, url: true, status: true, reason: true } }),
  ]);
  const users = await prisma.user.findMany({ where: { id: { in: entries.map((e) => e.userId) } }, select: { id: true, handle: true, displayName: true } });
  const instagram = new Map(follows.map((f) => [f.userId, igHandle(f.url)] as const));
  const read = readIgComments(
    comments,
    users.map((u) => ({ userId: u.id, instagram: instagram.get(u.id) ?? null, handle: u.handle, displayName: u.displayName })),
  );

  const byUrl = new Map(rows.map((r) => [r.url, r] as const));
  const has = new Set(rows.map((r) => r.userId));
  const sync: IgSync = { comments: comments.length, commenters: read.matched.length + read.waiting.length, added: 0, back: 0, gone: 0, waiting: read.waiting.length };
  for (const m of read.matched) {
    const url = igStepsUrl(m.username);
    const row = byUrl.get(url);
    if (row) {
      // The Instagram account already gave its tickets to an entry; a comment that came back counts again.
      if (row.status === "refused" && row.reason === IG_REFUSED.gone) {
        sync.back++;
        if (!opts.dryRun) await prisma.giveawayShare.update({ where: { id: row.id }, data: { status: "trust", reason: null }, select: { id: true } });
      }
      continue;
    }
    if (has.has(m.userId)) continue; // once an entrant a round, whichever Instagram account came first
    has.add(m.userId);
    sync.added++;
    // Dated by the comment, so one written before the close counts even when the job reads it after.
    if (!opts.dryRun)
      await prisma.giveawayShare.create({
        data: { giveaway: g.key, userId: m.userId, url, host: "instagram.com", kind: IG_STEPS_KIND, status: "trust", createdAt: new Date(m.at) },
        select: { id: true },
      });
  }
  const tagging = new Set([...read.matched.map((m) => m.username)]);
  const commented = new Set([...tagging, ...read.waiting.filter((w) => w.why !== "no-tag").map((w) => w.username)]);
  for (const r of rows) {
    if (r.status === "refused" || commented.has(igStepsUser(r.url))) continue;
    sync.gone++;
    if (!opts.dryRun) await prisma.giveawayShare.update({ where: { id: r.id }, data: { status: "refused", reason: IG_REFUSED.gone }, select: { id: true } });
  }
  if (!opts.dryRun) {
    const report: IgReport = { at: new Date().toISOString(), comments: sync.comments, commenters: sync.commenters, credited: read.matched.length, waiting: read.waiting.slice(0, 500) };
    const json = JSON.parse(JSON.stringify(report));
    await prisma.opsSnapshot.upsert({ where: { key: igReportKey(g.key) }, create: { key: igReportKey(g.key), json }, update: { json } });
  }
  return sync;
}

/** The weekly look at the post's likes and our followers. Returns how many rows it settled; an unknown username is skipped. */
export async function checkIgSteps(g: Giveaway, checks: { username: string; follows: boolean; liked: boolean }[]): Promise<number> {
  if (await prisma.giveawayDraw.findFirst({ where: { giveaway: g.key }, select: { id: true } })) throw new Error("This giveaway has been drawn.");
  let n = 0;
  for (const c of checks) {
    const user = igHandle(c.username);
    if (!user) continue;
    const r = await prisma.giveawayShare.updateMany({
      // A deleted comment stays refused until it is back: a like can't stand in for it.
      where: { giveaway: g.key, kind: IG_STEPS_KIND, url: igStepsUrl(user), OR: [{ reason: null }, { reason: { not: IG_REFUSED.gone } }] },
      data: igVerdict(c),
    });
    n += r.count;
  }
  return n;
}

export interface IgAdmin {
  report: IgReport | null;
  rows: { username: string; name: string; status: string; reason: string | null }[];
}
/** /admin/giveaway: who has the bonus and whose comment is waiting. */
export async function igAdmin(g: Giveaway): Promise<IgAdmin | null> {
  if (!g.igPost) return null;
  const [snap, rows] = await Promise.all([
    prisma.opsSnapshot.findUnique({ where: { key: igReportKey(g.key) } }),
    prisma.giveawayShare.findMany({ where: { giveaway: g.key, kind: IG_STEPS_KIND }, select: { userId: true, url: true, status: true, reason: true }, orderBy: { createdAt: "asc" }, take: 2000 }),
  ]);
  const users = await prisma.user.findMany({ where: { id: { in: rows.map((r) => r.userId) } }, select: { id: true, displayName: true } });
  const name = new Map(users.map((u) => [u.id, u.displayName] as const));
  return {
    report: (snap?.json as unknown as IgReport) ?? null,
    rows: rows.map((r) => ({ username: igStepsUser(r.url), name: name.get(r.userId) ?? "?", status: r.status, reason: r.reason })),
  };
}
