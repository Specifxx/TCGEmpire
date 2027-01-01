# Fast news from Riot

Ban posts and official Legacy reveals reach RiftCompare within about 20 minutes of Riot's own page, with no release, no merge and
nobody involved (Bill, 1 Jan 2027: "do it all automated with little to no effort from me"). Built 2027-01-01; DECISIONS.md has why.

## What happens

1. `.github/workflows/fast-news-watch.yml` (`scripts/fast-news-watch.sh`) is always running: every ten minutes from
   14:00 to 02:00 UTC, when Riot posts, and every half hour otherwise, `scripts/fast-news-watch.ts` reads Riot's news list, any ban post
   in it we do not hold, and (until Legacy's release) Riot's card gallery.
2. What is new goes into `src/lib/fast-news/data/` and is committed to `main` by the job. The subject never carries `[deploy]`.
3. Five and a half minutes later (GitHub's raw files are cached for five) it purges `/api/revalidate?scope=fast-news` or
   `scope=legacy-reveals`, and tells IndexNow.

| File | Holds |
| --- | --- |
| `bans.json` | each wave: Riot's address and title, both dates, the cards and formats |
| `ban-details.json` | the facts and Riot's words the post prints |
| `legacy-gallery.json` | Legacy cards in Riot's own gallery, with when we first saw each |
| `problems.json` | ban posts it could not read, and why |
| `ignored.json` | addresses of Riot posts it must leave alone (written by hand) |

A wave gets one post (`/blog/riftbound-<month>-<year>-bans`), a section in the ban guide, and its rows in the ban table. The cards'
own pages get the ban notice with the next daily release. An official Legacy card joins `/sets/legacy/gallery`, the spoilers post and
its feed, unless we captured it first: then our entry stays.

GitHub starts our scheduled runs six to nine hours apart whatever the cron says, which is why a run stays and its last step starts the next
one. The schedule only brings the watch back after a run that failed or was cancelled.

## Rules

- Only Riot's own pages. No model writes or reads anything; the code copies names, dates and short quotes, and links the source.
- It refuses what it does not understand (an unknown card, a missing date, an unban or a restriction, a list that repeats bans we
  have). Nothing is published then. **Never loosen the parser to get a post through without adding that post to the tests.**
- One post per announcement. No page for a single reveal, and no page for news with no cards in it.
- Posts stay out of `ARTICLES`. To take one over by hand, write an article with the same slug: it replaces the watcher's.

## When the ops check "Fast news from Riot" is red

1. `problems.json` on `main` says why. Run the workflow with `replay` ticked to see what it makes of every ban post in Riot's list.
2. If the post is readable: teach `src/lib/fast-news/parse-ban.ts`, add the post under `tests/fixtures/riot/`, merge. The next run publishes it.
3. If it is a person's job (an unban, a restricted list): update `HAND_BANNED_CARDS` and `HAND_UPDATED` in `src/lib/banlist.ts` and the
   guide, and add the post's address to `ignored.json`. Waves dated on or before `HAND_UPDATED` are never read again.
4. If a page changed shape: `src/lib/fast-news/riot-pages.ts`.
