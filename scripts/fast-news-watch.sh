#!/usr/bin/env bash
# One sitting of the fast news watch (fast-news-watch.yml, docs/fast-news.md): read Riot, commit what is new, refresh the pages that
# show it, wait, again. GitHub starts this repository's scheduled runs six to nine hours apart whatever their cron says (measured
# 2026-12-28 to 2027-01-01), so a run that read once would bring news half a day late. A run stays instead, until just before GitHub's six-hour limit, and the next
# one is started by the workflow's last step. Every ten minutes while Riot posts (14:00 to 02:00 UTC; all four ban posts of 2026 fell inside),
# every half hour otherwise.
set -uo pipefail
SITE_URL="https://riftcompare.com"
END=$((SECONDS + ${SIT_MINUTES:-330} * 60))

purge() {
  local code
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 60 -X POST "$SITE_URL/api/revalidate?$1" -H "Authorization: Bearer $CRON_SECRET" || true)
  echo "revalidate $1 -> HTTP ${code:-000}"
  [ "$code" = "200" ] || echo "::warning::Purge answered ${code:-000}; the news waits for the next release."
}

publish() { # bans reveals slug
  git add src/lib/fast-news/data
  git commit -qm "data: news from Riot (bans or official reveals)"
  local i pushed=""
  for i in 1 2 3 4 5; do
    if git push -q origin HEAD:main; then pushed=1; break; fi
    git pull -q --rebase origin main || { git rebase --abort; break; }
    sleep $((i * 3))
  done
  if [ -z "$pushed" ]; then echo "::warning::Could not push; the next read tries again."; return; fi
  # A problem noted for the ops check changes no page.
  if [ "$1" != "true" ] && [ "$2" != "true" ]; then return; fi
  if [ -z "${CRON_SECRET:-}" ]; then echo "::warning::No CRON_SECRET secret: the news waits for the next release."; return; fi
  # raw.githubusercontent.com keeps a file for five minutes; purging sooner would cache the old one for a day.
  sleep 330
  local urls=() u code body
  if [ "$1" = "true" ]; then
    purge "scope=fast-news&slug=$3"
    urls+=("$SITE_URL/blog/$3" "$SITE_URL/guides/riftbound-banlist-explained")
  fi
  if [ "$2" = "true" ]; then
    purge "scope=legacy-reveals"
    urls+=("$SITE_URL/sets/legacy/gallery" "$SITE_URL/blog/riftbound-legacy-spoilers-set-6")
  fi
  sleep 10
  for u in "${urls[@]}"; do
    code=$(curl -sL -o /dev/null -w "%{http_code}" --max-time 60 -A "RiftCompareOpsMonitor/1.0" "$u" || true)
    echo "$u -> HTTP ${code:-000}"
    [ "$code" = "200" ] || echo "::warning::$u answered ${code:-000}."
  done
  body=$(jq -n '{host: "riftcompare.com", key: "43ac93dd97a44d4894bedf52d621c57c", keyLocation: "https://riftcompare.com/indexnow.txt", urlList: $ARGS.positional}' --args "${urls[@]}")
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 30 -H "Content-Type: application/json" -d "$body" https://api.indexnow.org/indexnow || true)
  echo "IndexNow -> HTTP ${code:-000}"
}

git config user.name "github-actions[bot]"
git config user.email "41898299+github-actions[bot]@users.noreply.github.com"
while :; do
  echo "== $(date -u +%FT%H:%MZ)"
  out=$(mktemp)
  GITHUB_OUTPUT="$out" npx --yes tsx@4 scripts/fast-news-watch.ts || echo "::warning::The read stopped early."
  if [ -n "$(git status --porcelain src/lib/fast-news/data)" ]; then
    publish "$(sed -n 's/^bans=//p' "$out")" "$(sed -n 's/^reveals=//p' "$out")" "$(sed -n 's/^slug=//p' "$out")"
  fi
  hour=$((10#$(date -u +%H)))
  if [ "$hour" -ge 2 ] && [ "$hour" -lt 14 ]; then wait=1800; else wait=600; fi
  [ $((SECONDS + wait)) -lt "$END" ] || break
  sleep "$wait"
  # Newest files and code; anything this run could not push is read afresh.
  git fetch -q --depth=1 origin main && git reset -q --hard origin/main
done
