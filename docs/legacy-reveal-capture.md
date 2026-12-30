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
   A Signature is a card of its own: its own row and its own log entry, with the star in the
   number ("252*/239", `spoiler-lgc-252s-<name>`), beside the unsigned "252/239".
   Two-domain cards: the top gem. Icons in text: `[S]` Might, `[A]` any rune, `[T]`
   exhaust, `[1]` energy, keywords in brackets (`[Reaction]`, `[Deflect 3]`).
2. `src/lib/reveals/legacy-reveals.json`: append an entry with the same `externalId`,
   `revealedAt` (UTC, when it was first shown in full), `kind`
   (`official` | `partner` | `stream` | `event`), `shownBy`, `source` {name, url},
   optional `imageVia` {name, url} when we host someone else's capture or render,
   `image` "/legacy-spoilers/<same>.jpg", `imageFrom` (direct image URL) and an
   optional one-line `note`. Also `typeLine`, the printed type line without its domains
   ("Champion Unit, Freljord"), and `domains` for a two-domain card (["Mind", "Order"]).
3. Push the branch (`claude/*`). `.github/workflows/reveal-images.yml` fetches every
   missing image into `public/legacy-spoilers/` (600 px JPEG, under 150 KB, and a 300 px
   copy in `thumb/`, and a sharpened 1200 px copy in `hd/` for the gallery's full screen) and commits it back. Pull, look at each image, then run
   `npx tsx --test tests/legacy-reveals.test.ts tests/manual-cards.test.ts`.
4. Open the PR and merge at once: a card is on the site **about seven minutes after the
   merge**, without a release. `legacy-reveals-live.yml` purges the spoilers post, the
   Signature page and the feed, which read the log, the card text and the pictures from `main`
   (`src/lib/reveals/legacy-live.ts`); `/sets/legacy` follows within six hours. The card's
   own page still comes with the next daily release (`build-db-push.sh` runs
   `add-manual-cards.ts`), and the gallery links it from then on.
5. When Riot's own gallery later lists a number we captured, `set-reveals.yml` skips it
   (the manual row owns it); swap the row's image to Riot's art and set `kind` stays as
   first revealed.

## After each batch

- Read the live post once (`/blog/riftbound-legacy-spoilers-set-6`): the new cards lead the
  gallery and their text is in the card list. Its count, title, description and date follow
  the log by themselves; the prose does not, so change a sentence there only when a reveal
  makes it wrong or answers it (a new Legend, a new keyword).
- A batch with a Signature, an overnumbered card or an alternate art: read
  `/blog/riftbound-legacy-signature-cards` too. Its list, its Legend table and its title
  follow the log by the star and the number alone, so a missing star files a Signature as
  overnumbered. The first Signature makes some of its prose wrong ("None had been shown",
  "look for 252\*/239"): change those sentences the same day.
- Add a line to `/mnt/project-files/seo/legacy-preview-log.md`.
- Draft the Reddit post (r/riftboundtcg: link post to the spoilers post or `/sets/legacy`,
  short body with one simple table, never "I run/built this") and the Discord hub
  post in `/mnt/project-files/reddit/launches/<date>-legacy-reveals/posts.md`.
- If a new Legend appears, update `LEGACY_LEGENDS_CONFIRMED` in `src/lib/sets/legacy.ts`
  only when Riot itself shows it (a capture is a sighting, not a confirmation).

## Public leaks (owner, 2026-12-30)

The owner wants the gallery to hold the leaks too. A leak that is already public (a photo or video anyone can open) goes in
`src/lib/reveals/legacy-leaks.ts`, never in the reveal log or `prisma/manual-cards.json`: name, what can be read off the photo, the
source, and the picture squared up in `public/legacy-legends/flat/` (1200 px webp, 600 px jpg). It is labelled "Leaked", has no card
page and no price, and leaves by itself when the log gets a card with the same name. The rules above still hold: never a private Discord, a datamined
file or anything its owner asked to be taken down. Never paint in what a photo does not show.
