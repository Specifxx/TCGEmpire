# Review rules

Flag these in any diff, in addition to correctness bugs:

- A `[deploy]`, `[urgent]` or `[preview]` marker in a commit or PR subject that the owner did not ask for.
- A new or changed `revalidate` under 21600, a `generateStaticParams` that prerenders data-heavy pages, or a cache wrapped around a loader that already caches itself.
- A database read added to a page or route, or anything private written to a public `data/` directory.
- A change to an eBay or Amazon row that lets it be ranked, counted as a store, labelled the cheapest, or used in alerts, feeds, deals or JSON-LD. Amazon prices must never be committed or stored.
- A matcher rule loosened to raise match counts. Rules may only refuse; a new rule needs a real store title in its test.
- A changed public URL without a 301 redirect map and a pinning test, a changed host, a pop-up, interstitial or `window.open` on load, or a link to a site on the other side of the network.
- A new scheduled job, external API or limit with no check added to the ops monitor.
- A secret, key or private visitor data in code, logs or committed files.
- A non-obvious decision with no entry in `DECISIONS.md`.

Skip style nits and formatting.
