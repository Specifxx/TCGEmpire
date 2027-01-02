// Weekly (.github/workflows/giveaway-instagram.yml): reads every comment on the giveaway's Instagram post and hands them to
// /api/cron/giveaway-instagram, which gives the +500 tickets (lib/giveaway-ig.ts). The log is public: it prints counts only, never
// a username, a comment or the token. Any page of comments it can't read stops the run, so nobody loses tickets to a half-read list.
const { CRON_SECRET, IG_ACCESS_TOKEN_RIFT: TOKEN, IG_USER_ID_RIFT: IG_USER, DRY } = process.env;
const SITE = "https://riftcompare.com/api/cron/giveaway-instagram";
const GRAPH = "https://graph.facebook.com/v21.0";
const die = (m) => {
  console.error(`::error::${m}`);
  process.exit(1);
};
if (!CRON_SECRET) die("CRON_SECRET is not set as an Actions secret.");

const auth = { Authorization: `Bearer ${CRON_SECRET}` };
const list = await fetch(SITE, { headers: auth });
if (list.status === 404) {
  console.log("::warning::The route is not deployed yet; it ships with the next release.");
  process.exit(0);
}
if (!list.ok) die(`RiftCompare answered HTTP ${list.status}`);
const { posts } = await list.json();
if (!posts.length) {
  console.log("No open giveaway has an Instagram post.");
  process.exit(0);
}
if (!TOKEN || !IG_USER) die("IG_ACCESS_TOKEN_RIFT and IG_USER_ID_RIFT are not set as Actions secrets.");

async function* pages(path, fields) {
  let after = "";
  for (let i = 0; i < 400; i++) {
    const r = await fetch(`${GRAPH}/${path}?fields=${fields}&limit=50${after ? `&after=${encodeURIComponent(after)}` : ""}`, { headers: { Authorization: `Bearer ${TOKEN}` } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !Array.isArray(j.data)) die(`Instagram answered HTTP ${r.status}, code ${j.error?.code ?? "none"}`);
    yield j.data;
    after = j.paging?.next ? j.paging?.cursors?.after : "";
    if (!after) return;
  }
  die("More comments than this job can read.");
}

const shortcode = (u) => /\/(?:p|reel)\/([^/?]+)/.exec(u ?? "")?.[1];
for (const { giveaway, post } of posts) {
  let id = null;
  for await (const page of pages(`${IG_USER}/media`, "id,permalink")) {
    id = page.find((m) => shortcode(m.permalink) === shortcode(post))?.id ?? null;
    if (id) break;
  }
  if (!id) die(`${giveaway}: the post is not on the account.`);
  const comments = [];
  for await (const page of pages(`${id}/comments`, "text,timestamp,username,from"))
    for (const c of page) {
      const username = c.username ?? c.from?.username;
      if (username) comments.push({ username, text: c.text ?? "", at: new Date(c.timestamp).toISOString() });
    }
  const r = await fetch(`${SITE}?dry=${DRY === "1" ? 1 : 0}`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ giveaway, comments }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) die(`${giveaway}: RiftCompare answered HTTP ${r.status}`);
  console.log(`${giveaway}: ${JSON.stringify(j)}`);
}
