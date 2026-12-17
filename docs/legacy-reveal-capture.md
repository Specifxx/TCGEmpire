# Legacy reveal capture (runbook)

Owner's ask (2026-12-17): beat Riot's own card gallery the way Radiance did, by
capturing every Legacy card the day it is shown, on stream or anywhere public,
with credit. Legacy releases 29 January 2027; Pre-Rift is 22 to 28 January.
Daily reveals are expected from early January (Radiance's partners started 25
days before release).

## Where to look, every run

1. Riot: playriftbound.com news and card gallery; the Riftbound X/Instagram/YouTube
   accounts; Riot's Twitch VODs of any stage or stream slot.
2. Preview partners and coverage: riftbound.gg/spoilers, riftbound.org/previews/lgc-legacy,
   riftbound.zone/en/spoilers, collexstash; creators Riot names as preview partners.
3. Community: r/riftboundtcg (new + top today), public YouTube/Twitch streams that
   show a card on screen, event photos posted publicly.
4. China/other regions: playriftbound.com/zh-cn news (sets can surface there first).

Compare against `src/lib/reveals/legacy-reveals.json`. Anything not in it is a new reveal.

## What may go in

- A card shown publicly: by Riot, a preview partner, on a public stream or stage, or
  photographed at a public event. Credit who showed it and link the public post or VOD.
- Never a private Discord, a leaked file, a datamined asset or anything posted
  against its owner's wishes. If in doubt, leave it out (a test refuses Discord
  channel, file-share and paste links).
- Read every field off the card image: name, number, domain gem(s), type, cost,
  Might, rarity gem, text. A field you cannot read is left out or noted, never guessed.

## How to add a card (one PR per batch)

1. `prisma/manual-cards.json`: append a row, `externalId` `spoiler-lgc-<nnn>-<name>`,
   `setCode` "LGC", `setName` "Legacy", `collectorNumber` "NNN/239" (runes "R01A"),
   `imageUrl` and `imageThumbUrl` `https://riftcompare.com/legacy-spoilers/<same>.jpg`.
   Two-domain cards: the top gem. Icons in text: `[S]` Might, `[A]` any rune, `[T]`
   exhaust, `[1]` energy, keywords in brackets (`[Reaction]`, `[Deflect 3]`).
2. `src/lib/reveals/legacy-reveals.json`: append an entry with the same `externalId`,
   `revealedAt` (UTC, when it was first shown in full), `kind`
   (`official` | `partner` | `stream` | `event`), `shownBy`, `source` {name, url},
   optional `imageVia` {name, url} when we host someone else's capture or render,
   `image` "/legacy-spoilers/<same>.jpg", `imageFrom` (direct image URL) and an
   optional one-line `note`.
3. Push the branch (`claude/*`). `.github/workflows/reveal-images.yml` fetches every
   missing image into `public/legacy-spoilers/` (600 px JPEG, under 150 KB) and commits
   it back. Pull, look at each image, then run `npx tsx --test tests/legacy-reveals.test.ts tests/manual-cards.test.ts`.
4. Open the PR and merge. The cards get their pages and join the gallery
   (`/sets/legacy#legacy-reveals`, the spoilers post, `/feeds/legacy-reveals.xml`) with
   the next production build (`build-db-push.sh` runs `add-manual-cards.ts`). Content
   rides the daily release; a big reveal day can ask the owner for an urgent release.
5. When Riot's own gallery later lists a number we captured, `set-reveals.yml` skips it
   (the manual row owns it); swap the row's image to Riot's art and set `kind` stays as
   first revealed.

## After each batch

- Add a line to `/mnt/project-files/seo/legacy-preview-log.md`.
- Draft the Reddit post (r/riftboundtcg: link post to the spoilers post or `/sets/legacy`,
  short body with one simple table, never "I run/built this") and the Discord hub
  post in `/mnt/project-files/reddit/launches/<date>-legacy-reveals/posts.md`.
- If a new Legend appears, update `LEGACY_LEGENDS_CONFIRMED` in `src/lib/sets/legacy.ts`
  only when Riot itself shows it (a capture is a sighting, not a confirmation).
