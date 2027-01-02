#!/bin/bash
# Installs one app in the simulator, opens each tab with sample cards and takes a picture: screens.sh <site> <bundle> <app> <out>
set -euo pipefail
site=$1 bundle=$2 app=$3 out=$4; mkdir -p "$out"
# The folding iPhone has two screens, which the screenshot tool refuses. The newest iOS here with the biggest iPhone it starts. Runner images differ in what they list, so each pair is tried until one boots.
xcrun simctl list -j runtimes devicetypes > /tmp/sims.json
python3 - > /tmp/pairs <<'PY'
import json
d = json.load(open('/tmp/sims.json'))
big = lambda ts: [t['identifier'] for t in ts if 'iPhone' in t['name'] and 'Pro Max' in t['name']][::-1]
phone = lambda ts: [t['identifier'] for t in ts if 'iPhone' in t['name'] and 'Duo' not in t['name']][::-1]
for r in [r for r in d['runtimes'] if 'iOS' in r['name'] and r['isAvailable']][::-1]:
    own = r.get('supportedDeviceTypes') or []
    for t in (big(own) or big(d['devicetypes']))[:4] + phone(own)[:4]: print(r['identifier'], t)
PY
id=""
while read -r runtime type; do
  echo "trying $runtime $type"
  new=$(xcrun simctl create scan "$type" "$runtime" </dev/null) || continue
  if xcrun simctl boot "$new" </dev/null; then id=$new; break; fi
  xcrun simctl delete "$new" </dev/null || true
done < /tmp/pairs
[ -n "$id" ] || { echo "no simulator started"; cat /tmp/pairs; exit 1; }
xcrun simctl bootstatus "$id" -b >/dev/null
xcrun simctl status_bar "$id" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4
xcrun simctl install "$id" "$app"
xcrun simctl privacy "$id" grant camera "$bundle" || true
# The dearest card of each of the newest sets, and a photo of one of them.
python3 scripts/sample.py "App/Packs/$site.tsv" /tmp/sample
ids=$(cat /tmp/sample/ids)
data=$(xcrun simctl get_app_container "$id" "$bundle" data); cp /tmp/sample/photo.jpg "$data/Documents/photo.jpg"
shot() { local name=$1; shift
  xcrun simctl terminate "$id" "$bundle" 2>/dev/null || true
  xcrun simctl launch --stdout="$out/$name.log" --stderr="$out/$name.log" "$id" "$bundle" -demoCards "${cards-$ids}" "$@" >/dev/null
  sleep 22; xcrun simctl io "$id" screenshot "$out/$name.png" >/dev/null 2>&1; }
shot 1-scan -demoTab 0 -demoPhoto "$data/Documents/photo.jpg"
shot 2-collection -demoTab 1
shot 3-extra -demoTab 2 -demoDeck "4 Lightning Bolt;4 Counterspell;1 Sol Ring;2 Swords to Plowshares;1 Rhystic Study;1 Cyclonic Rift"
shot 4-search -demoTab 3 -demoQuery "$(cat /tmp/sample/query)"
shot 7-prices -demoTab 3 -demoWatch YES
shot 8-sealed -demoTab 3 -demoSealed YES
shot 5-card -demoTab 3 -demoWatch YES -demoOpen "$(cut -d, -f1 /tmp/sample/ids)"
cards="" shot 6-first-run -demoTab 1
# Moving cards through the live scanner (Live.swift); its answers go in the log.
cp -R /tmp/sample/live "$data/Documents/live"
xcrun simctl terminate "$id" "$bundle" 2>/dev/null || true
xcrun simctl launch --stdout="$out/9-live.log" --stderr="$out/9-live.log" "$id" "$bundle" -demoTab 0 -demoCards "" -demoLive "$data/Documents/live" >/dev/null
for _ in $(seq 25); do sleep 10; grep -q "LIVE DONE" "$out/9-live.log" && break; done
xcrun simctl io "$id" screenshot "$out/9-live.png" >/dev/null 2>&1; grep LIVE "$out/9-live.log" || { echo "the live scan said nothing"; exit 1; }
xcrun simctl shutdown "$id"; xcrun simctl delete "$id"
ls -la "$out"
