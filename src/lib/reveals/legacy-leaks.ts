// Legacy cards that have LEAKED and that Riot has not shown (2026-12-30, owner: "a card gallery that has pretty much all the
// leaks"). Kept apart from legacy-reveals.json on purpose: that log is what Riot, a partner or a public stage showed, and it
// feeds the catalogue, card pages and counts. Nothing here ever becomes a Card row, a price or a "confirmed" fact.
//
// What may go in: a picture already spread in public, credited to where we saw it. Never a private Discord, a stolen file or a
// datamined asset. When Riot shows the card, its log entry has the same name and the leak drops out by itself (openLeaks).
//
// The pictures are photos of oversized store display cards taken at an angle. public/legacy-legends/flat/ holds them turned
// square and sharpened; where the photo cut a card off, that part is left as a soft shade of the photo, never drawn in.
import type { RevealEntry } from "@/lib/reveals/legacy";

export interface LegacyLeak {
  slug: string;
  name: string;
  /** Only what can be read on the photo. */
  collectorNumber?: string;
  type: string;
  domains: string[];
  text: string;
  note?: string;
  seenAt: string;
}

export const LEGACY_LEAK_SOURCE = { name: "Mindwarp on YouTube", url: "https://www.youtube.com/watch?v=6IZ7766JixE" };

export const LEGACY_LEAKS: LegacyLeak[] = [
  {
    slug: "karma-enlightened-one",
    name: "Karma, Enlightened One",
    collectorNumber: "219/239",
    type: "Legend",
    domains: ["Calm", "Order"],
    text: "At the end of your turn → Ready up to 1 rune for each card type you've played and/or created this turn. (Unit, gear, and spell are types.)",
    seenAt: "2026-12-24",
  },
  {
    slug: "vladimir-crimson-reaper",
    name: "Vladimir, Crimson Reaper",
    collectorNumber: "211/239",
    type: "Legend",
    domains: ["Fury", "Order"],
    text: "Exhaust, Kill a friendly unit: Put a +1 Might counter on a unit.\n3 energy + 1 Power, Exhaust, Kill a friendly Mighty unit: Put five +1 Might counters on a unit.",
    seenAt: "2026-12-24",
  },
  {
    slug: "illaoi-kraken-priestess",
    name: "Illaoi, Kraken Priestess",
    collectorNumber: "225/239",
    type: "Legend",
    domains: ["Body", "Chaos"],
    text: "When you play a card from anywhere other than your hand, you may exhaust me to → Create a 1 Might Bilgewater Tentacle unit token.\n2 energy + 1 Power, Exhaust: Give token units you control +1 Might…",
    note: "The photo cuts off the end of the last line.",
    seenAt: "2026-12-24",
  },
  {
    slug: "heimerdinger-revered-inventor",
    name: "Heimerdinger, Revered Inventor",
    type: "Legend",
    domains: ["Calm", "Mind"],
    text: "2 energy, Exhaust: Create a Scrap gear token exhausted. (It has \"Reaction: Exhaust, Kill this: Add 1 energy.\")",
    note: "The photo cuts off the first digit of its number, which ends in 13/239.",
    seenAt: "2026-12-24",
  },
  {
    slug: "tryndamere-barbarian-king",
    name: "Tryndamere, Barbarian King",
    type: "Legend",
    domains: ["Fury", "Body"],
    text: "When one or more friendly units are dealt non-combat damage and survive, you may exhaust me to → Put a +1 Might counter on each of them.\nWhen you conquer → Ready me.",
    note: "The photo cuts off its number.",
    seenAt: "2026-12-24",
  },
];

/** The leaks Riot has not answered yet: a card leaves the moment the log has one with its name. */
export function openLeaks(log: Pick<RevealEntry, "name">[], leaks: LegacyLeak[] = LEGACY_LEAKS): LegacyLeak[] {
  const shown = new Set(log.map((e) => e.name));
  return leaks.filter((l) => !shown.has(l.name));
}

export const leakImage = (l: LegacyLeak, size: "tile" | "full" = "tile") => `/legacy-legends/flat/${l.slug}${size === "tile" ? "-600.jpg" : ".webp"}`;
