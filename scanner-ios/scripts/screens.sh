#!/bin/bash
# Installs one app in the simulator, opens each tab with sample cards and takes a picture: screens.sh <site> <bundle> <app> <out>
set -euo pipefail
site=$1 bundle=$2 app=$3 out=$4; mkdir -p "$out"
# The newest iOS here and the biggest iPhone that iOS runs on (the newest phone of all can be too new for it).
read -r runtime type < <(xcrun simctl list runtimes -j | python3 -c "
import json,sys
r=[r for r in json.load(sys.stdin)['runtimes'] if r.get('platform')=='iOS' and r['isAvailable']][-1]
t=[d for d in r['supportedDeviceTypes'] if 'Pro Max' in d['name']]
print(r['identifier'], t[-1]['identifier'])")
echo "$runtime $type"
id=$(xcrun simctl create scan "$type" "$runtime")
xcrun simctl boot "$id"; xcrun simctl bootstatus "$id" -b >/dev/null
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
shot 5-card -demoTab 3 -demoOpen "$(cut -d, -f1 /tmp/sample/ids)"
cards="" shot 6-first-run -demoTab 1
xcrun simctl shutdown "$id"; xcrun simctl delete "$id"
ls -la "$out"
