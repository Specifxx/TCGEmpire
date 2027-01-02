# The iPhone card scanners

Three apps from one codebase: RiftCompare, DexCompare and MTG Compare. Each reads a card on the phone with Apple's Vision, matches it against a card list
that ships inside the app, and shows that site's own prices. No server call, no account, no cost per scan.

- `Sources/ScanCore`: the engine. `CardReader` finds the card and reads it, `Matcher` ranks the printings, `PictureCheck` settles look-alikes.
- `Sources/scan-eval`: the accuracy test, run by `scanner-accuracy.yml`. Change the engine only with its numbers in front of you.
- `App/Shared`: the screens. `App/Sites/<site>`: what makes each app its own (colours, collection style, sets or deck check, notices, icon).
- `scripts/build-packs.mjs`: the card lists, from the sites' committed public data. `scanner-packs.yml` republishes them every evening.
- `store/listings.json`: the App Store texts.

On a Mac: `node scripts/build-packs.mjs --rift .. --dex <CompareEmpire>/apps/dexcompare-sealed --mtg <mtgcompare> --out App/Packs`, then `xcodegen`.

When Apple puts an app live: set its number as `APP_STORE_ID` in that site's `src/lib/app-store.ts`. Apple's badge and Safari's app banner show from that site's next release.
