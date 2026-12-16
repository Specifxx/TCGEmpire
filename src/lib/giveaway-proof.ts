import { prisma } from "@/lib/db";
import { escapeHtml, emailButton, emailShell, sendEmail } from "@/lib/email";
import { SITE_URL } from "@/lib/site";
import { GIVEAWAYS, GIVEAWAY_SITES, sitePath, type Giveaway, type GiveawaySite } from "@/lib/giveaway";
import { signProofToken } from "@/lib/giveaway-draw";
import { UNNAMED_WINNER } from "@/lib/giveaway-server";

// Winner proof (owner, 2026-12-16: "so people feel the giveaway is real"): after a prize is posted, the winner gets a private link
// (/giveaway/proof#t=<token>) to share a photo of it and an honest review of the site. It is OPTIONAL: nothing about the prize, the
// draw or any entry depends on it, and nothing is paid or rewarded for a review, good or bad. Every photo and review is checked by hand
// on /admin/giveaway before it shows; an approved one shows on the giveaway pages and the winners hub only, and a name only when the
// winner also chose to show their first name at the claim. No address, phone or email is ever part of it.

export const PROOF_PHOTO_MAX = 90_000;
const PHOTO_RE = /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;
export const PROOF_REVIEW_MAX = 600;

/** The winner's latest draw, when that winner's prize has been claimed or posted (the only time the proof link works). */
async function eligibleDraw(g: Giveaway, userId: string) {
  const d = (await prisma.giveawayDraw.findMany({ where: { giveaway: g.key }, orderBy: { attempt: "desc" }, take: 1 }))[0];
  return d && d.winnerId === userId && (d.status === "claimed" || d.status === "shipped") ? d : null;
}

export type ProofState =
  | { ok: false }
  | {
      ok: true;
      prize: string;
      title: string;
      imageUrl: string;
      proof: { status: string; review: string | null; rating: number | null; showName: boolean; hasPhoto: boolean } | null;
    };

/** What the proof page needs: the prize, and the winner's proof so far (the photo itself is not sent back, only that one exists). */
export async function proofState(g: Giveaway, userId: string): Promise<ProofState> {
  if (!(await eligibleDraw(g, userId))) return { ok: false };
  const p = await prisma.giveawayProof.findUnique({ where: { giveaway_userId: { giveaway: g.key, userId } } }).catch(() => null);
  return {
    ok: true,
    prize: g.prize,
    title: g.title,
    imageUrl: g.imageUrl,
    proof: p ? { status: p.status, review: p.review, rating: p.rating, showName: p.showName, hasPhoto: !!p.photoImage } : null,
  };
}

export interface ProofInput {
  photoImage?: unknown;
  review?: unknown;
  rating?: unknown;
  showName?: unknown;
  consent?: unknown;
}

/** Saves the winner's proof. Every save goes back to pending, so an edit is checked by hand again. */
export async function saveProof(g: Giveaway, userId: string, input: ProofInput): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!(await eligibleDraw(g, userId))) return { ok: false, status: 403, error: "This link isn't for a posted prize." };
  if (input.consent !== true) return { ok: false, status: 400, error: "Please tick the box so we know you're happy for us to show it." };
  const photo = typeof input.photoImage === "string" && input.photoImage.length > 0 ? input.photoImage : null;
  if (photo && (photo.length > PROOF_PHOTO_MAX || !PHOTO_RE.test(photo))) {
    return { ok: false, status: 400, error: "That photo didn't come through. Please try a smaller JPEG or PNG." };
  }
  const review = typeof input.review === "string" ? input.review.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, PROOF_REVIEW_MAX) : "";
  if (review && /@\S+\.\S+|https?:\/\/|www\./i.test(review)) {
    return { ok: false, status: 400, error: "Please leave out links and email addresses in your words. We can't show those." };
  }
  const rating = typeof input.rating === "number" && Number.isInteger(input.rating) && input.rating >= 1 && input.rating <= 5 ? input.rating : null;
  if (!photo && !review && rating === null) {
    return { ok: false, status: 400, error: "Add a photo, a few words, or a rating. Or just leave it, that's fine too." };
  }
  const data = {
    photoImage: photo,
    review: review || null,
    rating,
    showName: input.showName === true,
    status: "pending",
    reviewedAt: null,
  };
  try {
    await prisma.giveawayProof.upsert({
      where: { giveaway_userId: { giveaway: g.key, userId } },
      create: { giveaway: g.key, userId, ...data },
      update: data,
    });
  } catch (e) {
    console.error("[giveaway] proof save failed:", e);
    return { ok: false, status: 503, error: "Couldn't save that. Please try again." };
  }
  return { ok: true };
}

/** Approved proofs for the public pages: every site's, or one site's. Never a user id, email or address. */
export async function publicProofs(site: GiveawaySite | null) {
  const keys = GIVEAWAYS.filter((g) => !site || g.site === site).map((g) => g.key);
  if (keys.length === 0) return [];
  const rows = await prisma.giveawayProof
    .findMany({
      where: { status: "approved", giveaway: { in: keys } },
      orderBy: { reviewedAt: "desc" },
      take: 60,
      select: { giveaway: true, userId: true, photoImage: true, review: true, rating: true, showName: true },
    })
    .catch(() => []);
  if (rows.length === 0) return [];
  const [claims, draws] = await Promise.all([
    prisma.giveawayClaim.findMany({
      where: { OR: rows.map((r) => ({ giveaway: r.giveaway, userId: r.userId })) },
      select: { giveaway: true, userId: true, spotlightName: true, spotlightHidden: true },
    }),
    prisma.giveawayDraw.findMany({
      where: { OR: rows.map((r) => ({ giveaway: r.giveaway, winnerId: r.userId })) },
      select: { giveaway: true, winnerId: true, publicName: true },
    }),
  ]);
  const out = [];
  for (const r of rows) {
    const g = GIVEAWAYS.find((x) => x.key === r.giveaway);
    if (!g) continue;
    const c = claims.find((x) => x.giveaway === r.giveaway && x.userId === r.userId);
    const d = draws.find((x) => x.giveaway === r.giveaway && x.winnerId === r.userId);
    // A name only when the winner ticked the proof's own box AND chose to be shown as a winner at the claim.
    const name = r.showName && c && !c.spotlightHidden ? c.spotlightName?.trim() || d?.publicName || UNNAMED_WINNER : null;
    out.push({
      giveaway: g.key,
      site: g.site,
      siteName: GIVEAWAY_SITES[g.site].name,
      giveawayUrl: sitePath(g),
      prizeShort: g.prizeShort,
      photo: r.photoImage,
      review: r.review,
      rating: r.rating,
      name: name && name !== UNNAMED_WINNER ? name : null,
    });
  }
  return out;
}

/** The team's view (admin only): every winner of a claimed or posted prize, with the proof they sent, if any. */
export async function adminWinnerRows() {
  const rows = [];
  for (const g of GIVEAWAYS) {
    const d = (await prisma.giveawayDraw.findMany({ where: { giveaway: g.key }, orderBy: { attempt: "desc" }, take: 1 }))[0];
    if (!d || (d.status !== "claimed" && d.status !== "shipped")) continue;
    const p = await prisma.giveawayProof.findUnique({ where: { giveaway_userId: { giveaway: g.key, userId: d.winnerId } } }).catch(() => null);
    rows.push({
      giveaway: g.key,
      site: GIVEAWAY_SITES[g.site].name,
      prize: g.prize,
      userId: d.winnerId,
      posted: d.status === "shipped",
      proof: p ? { status: p.status, photo: p.photoImage, review: p.review, rating: p.rating, showName: p.showName } : null,
    });
  }
  return rows;
}

/** Approve or hide a proof, by hand (admin). Hidden is kept, never shown. */
export async function setProofStatus(g: Giveaway, userId: string, status: "approved" | "hidden"): Promise<boolean> {
  const p = await prisma.giveawayProof.findUnique({ where: { giveaway_userId: { giveaway: g.key, userId } } }).catch(() => null);
  if (!p) return false;
  await prisma.giveawayProof.update({ where: { id: p.id }, data: { status, reviewedAt: new Date() } });
  return true;
}

/**
 * Tells a winner the prize is posted, with the optional proof link (kind "posted"), or just invites them (kind "invite").
 * Goes to the address the winner confirmed at the claim, else the account's own. Optional for them, always.
 */
export async function sendProofEmail(g: Giveaway, userId: string, kind: "posted" | "invite"): Promise<boolean> {
  const [claim, user] = await Promise.all([
    prisma.giveawayClaim.findUnique({ where: { giveaway_userId: { giveaway: g.key, userId } }, select: { contactEmail: true } }).catch(() => null),
    prisma.user.findUnique({ where: { id: userId }, select: { email: true } }).catch(() => null),
  ]);
  const to = claim?.contactEmail || user?.email;
  if (!to) return false;
  const token = await signProofToken(g.key, userId);
  const url = `${SITE_URL}/giveaway/proof#t=${token}`;
  const site = escapeHtml(GIVEAWAY_SITES[g.site].name);
  const prize = escapeHtml(g.prize);
  const lead =
    kind === "posted"
      ? `We've posted your prize: <b>${prize}</b>, from the ${site} giveaway.`
      : `Thanks again for winning the ${site} giveaway (<b>${prize}</b>).`;
  const subject = kind === "posted" ? `Your ${GIVEAWAY_SITES[g.site].name} prize is on its way` : `A quick, optional note about your ${GIVEAWAY_SITES[g.site].name} prize`;
  const inner = `
    <tr><td style="padding:8px 32px 0;font-size:15px;line-height:1.6;color:#e5e9f0">${lead}</td></tr>
    <tr><td style="padding:12px 32px 0;font-size:14px;line-height:1.6;color:#b8c0cc">If you're happy to, we'd love a photo of it, and a few honest words about the site. It's completely optional. It changes nothing about your prize, and we'd post an honest review, good or bad, as it is.</td></tr>
    <tr><td style="padding:16px 32px 8px">${emailButton(url, "Share a photo or a review (optional)")}</td></tr>
    <tr><td style="padding:8px 32px 20px;font-size:12px;line-height:1.6;color:#6b7585">The link is private to you and lasts a year. If you'd rather not, just ignore this email.</td></tr>`;
  return sendEmail(to, subject, emailShell(kind === "posted" ? "Your prize is on its way" : "Your prize", inner, ""), {
    text: `${kind === "posted" ? `We've posted your prize: ${g.prize}.` : `Thanks again for winning the ${GIVEAWAY_SITES[g.site].name} giveaway.`} Optional: share a photo or an honest review: ${url}`,
  });
}
