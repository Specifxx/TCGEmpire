// The Instagram giveaway post's bonus (owner, 2027-01-02: "Follow, like, tag a friend ... if they do all of these steps, they get plus
// 500 tickets ... in the comments, like when you tag a friend, they should also enter their username"). DECISIONS.md, 2027-01-02.
//
// A weekly job reads the post's comments and this file decides which entrant each commenter is. Pure, so tests/giveaway-ig.test.ts
// pins it with comments as people type them. RULES MAY ONLY REFUSE: a comment that could be two entrants, or none, waits; it is
// never guessed. Instagram's API does not say who liked a post or who follows us, so those two are looked at by eye each week
// (/admin/giveaway) and again on the winner before the prize is posted.

import { igHandle, OUR_INSTAGRAM } from "./giveaway";

/** Follow, like and tag a friend, all three, once an entrant a round. */
export const IG_STEPS_POINTS = 500;
/** GiveawayShare.kind of the bonus: one row an Instagram account a round. */
export const IG_STEPS_KIND = "ig-steps";

export interface IgComment {
  username: string;
  text: string;
  /** ISO time it was written. */
  at: string;
}

export interface IgEntrant {
  userId: string;
  /** The Instagram username they added on /giveaway, if any. */
  instagram: string | null;
  /** Their community handle, if they chose one. */
  handle: string | null;
  displayName: string;
}

export type IgWait = "no-tag" | "no-username" | "unclear";
export interface IgRead {
  matched: { username: string; userId: string; at: string }[];
  waiting: { username: string; why: IgWait }[];
}

/** The bonus row's unique address: one Instagram account gives its tickets to one entry a round. */
export function igStepsUrl(username: string): string {
  return `https://www.instagram.com/${username.toLowerCase()}/?giveaway=steps`;
}
export function igStepsUser(url: string): string {
  return /instagram\.com\/([^/?]+)/.exec(url)?.[1] ?? "";
}

/** What an entrant can copy into the comment: their own username beside the friend they tag. */
export function igCommentFor(name: string): string {
  return `@yourfriend RiftCompare: ${name}`;
}

const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}_]+/gu, " ").trim();
const MARKER = /(?:\b(?:my\s+)?(?:rift\s*compare(?:\.com)?|riff\s*compare)\b(?:\s*(?:user\s*name|user|name|account|handle|id))?|\buser\s*name\b)\s*(?:is\b)?\s*[:=\-–]*\s*/giu;

/** The @names in a comment, lower case. */
function mentions(text: string): string[] {
  return [...text.matchAll(/@([A-Za-z0-9._]{1,30})/g)].map((m) => m[1].toLowerCase().replace(/\.+$/, "")).filter(Boolean);
}

/** The pieces of a comment that could be a RiftCompare username, best first. */
export function namesIn(text: string): string[] {
  const plain = text.replace(/@[A-Za-z0-9._]{1,30}/g, "\n");
  const out: string[] = [];
  // "RiftCompare: bill_y" says it outright.
  for (const line of plain.split("\n")) {
    const parts = line.split(MARKER);
    if (parts.length > 1) for (const p of parts.slice(1)) out.push(norm(p), norm(p).split(" ")[0]);
  }
  for (const line of plain.replace(MARKER, "\n").split("\n")) {
    const n = norm(line);
    const words = n.split(" ");
    out.push(n, words[0], words[words.length - 1]);
  }
  return [...new Set(out.filter((s) => s.length >= 3))];
}

/**
 * Which entrant each commenter is. A commenter counts once they have tagged someone (not us, not themselves) in any comment, and can be
 * matched to ONE entrant: by the Instagram username that entrant added on /giveaway, else by the username typed in the comment (their
 * community handle first, then their display name when no other entrant has the same one).
 */
export function readIgComments(comments: IgComment[], entrants: IgEntrant[]): IgRead {
  const index = (key: (e: IgEntrant) => string | null) => {
    const m = new Map<string, Set<string>>();
    for (const e of entrants) {
      const k = key(e);
      if (k) m.set(k, (m.get(k) ?? new Set()).add(e.userId));
    }
    return m;
  };
  const byInstagram = index((e) => igHandle(e.instagram));
  const byHandle = index((e) => e.handle?.toLowerCase() ?? null);
  const byName = index((e) => norm(e.displayName) || null);

  const people = new Map<string, IgComment[]>();
  for (const c of comments) {
    const user = igHandle(c.username);
    if (user) people.set(user, [...(people.get(user) ?? []), c]); // igHandle is null for our own account
  }

  const out: IgRead = { matched: [], waiting: [] };
  for (const [username, mine] of people) {
    const tags = [...new Set(mine.flatMap((c) => mentions(c.text)))].filter((t) => t !== OUR_INSTAGRAM && t !== username);
    // "@friend @bill_y": someone who put an @ on their own RiftCompare username. It names them; it isn't a friend.
    const ownTags = tags.length > 1 ? tags.filter((t) => byHandle.has(t)) : [];
    if (tags.length === 0) {
      out.waiting.push({ username, why: "no-tag" });
      continue;
    }
    const at = mine.map((c) => c.at).sort()[0];
    const added = byInstagram.get(username);
    let found: Set<string> = added?.size === 1 ? added : new Set();
    if (found.size === 0) {
      const names = mine.flatMap((c) => namesIn(c.text));
      for (const map of [byHandle, byName]) {
        found = new Set(names.flatMap((n) => [...(map.get(n) ?? [])]));
        if (found.size) break;
      }
      if (found.size === 0) found = new Set(ownTags.flatMap((t) => [...byHandle.get(t)!]));
    }
    if (found.size === 1) out.matched.push({ username, userId: [...found][0], at });
    else out.waiting.push({ username, why: found.size > 1 ? "unclear" : "no-username" });
  }
  return out;
}

/** Why a row stopped counting, as the entrant reads it. Only "gone" is undone by the job itself; the other two by the next weekly look. */
export const IG_REFUSED = {
  gone: "We can't see your comment on the post any more. Comment again to get it back.",
  follow: "We couldn't see you in our followers. Follow us and we'll look again next week.",
  like: "We couldn't see your like on the post. Like it and we'll look again next week.",
} as const;

export function igVerdict(c: { follows: boolean; liked: boolean }): { status: "ok" | "refused"; reason: string | null } {
  if (!c.follows) return { status: "refused", reason: IG_REFUSED.follow };
  if (!c.liked) return { status: "refused", reason: IG_REFUSED.like };
  return { status: "ok", reason: null };
}
