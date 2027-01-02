"""Sample cards for the screen pictures: sample.py <pack.tsv> <out dir>. Writes ids, query, name and photo.jpg."""
import os, subprocess, sys, urllib.request
pack, out = sys.argv[1:3]
os.makedirs(out, exist_ok=True)
sets, cards = [], []
for line in open(pack, encoding="utf-8"):
    f = line.rstrip("\n").split("\t")
    if f[0] == "S": sets.append(f[4])
    elif f[0] == "C" and f[8]:
        cards.append((int(f[2]), int(f[8].split("|")[0].split(":")[1]), f[1], f[3], f[6]))
today = next(l.split("\t")[3].strip() for l in open(pack, encoding="utf-8") if l[0] == "V")
picked = []
dated = any(sets)  # Riftbound's list carries no dates
for s in sorted((i for i, d in enumerate(sets) if not dated or (d and d <= today)), key=lambda i: sets[i], reverse=True)[:7]:
    picked += sorted((c for c in cards if c[0] == s and 200 <= c[1] <= 20000), key=lambda c: -c[1])[:4]
picked = picked[:22]
def fetch(c):
    url = c[4] or f"https://tcgplayer-cdn.tcgplayer.com/product/{c[2]}_in_1000x1000.jpg"
    data = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (Macintosh) card-scanner-test"}), timeout=30).read()
    open(f"{out}/card", "wb").write(data)
for c in picked:
    try: fetch(c); break
    except Exception as e: print("no picture", c[2], e)
# The card lying on a table, as a phone would see it.
subprocess.run(["sips", "-s", "format", "jpeg", "--resampleWidth", "760", f"{out}/card", "--out", f"{out}/photo.jpg"], check=True, stdout=subprocess.DEVNULL)
subprocess.run(["sips", "--padToHeightWidth", "2340", "1080", "--padColor", "5B4636", f"{out}/photo.jpg"], check=True, stdout=subprocess.DEVNULL)
open(f"{out}/ids", "w").write(",".join([c[2]] + [x[2] for x in picked if x is not c]))
open(f"{out}/query", "w").write(c[3].split(" - ")[0].split(" (")[0].split(",")[0])
print(c, len(picked))
