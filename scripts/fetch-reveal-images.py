"""Fetch reveal-log images that are missing from public/ (run by reveal-images.yml).

Reads every src/lib/reveals/*.json log; for each entry whose `image` (a path under
public/) does not exist yet and which names an `imageFrom` URL, downloads it,
converts it to an RGB JPEG 600 px wide (quality stepped down until under 150 KB)
and writes it. Never overwrites a file. Prints one line per image; a failed
download is reported and skipped, so one dead link never blocks the rest.
"""
import glob
import io
import json
import os
import sys
import urllib.request

from PIL import Image

UA = "Mozilla/5.0 (compatible; RiftCompareRevealBot/1.0; +https://riftcompare.com)"
MAX_BYTES = 150_000
failed = 0
for log in sorted(glob.glob("src/lib/reveals/*.json")):
    for e in json.load(open(log, encoding="utf-8")).get("entries", []):
        img, src = e.get("image"), e.get("imageFrom")
        if not img or not src:
            continue
        out = os.path.join("public", img.lstrip("/"))
        if os.path.exists(out):
            continue
        try:
            req = urllib.request.Request(src, headers={"User-Agent": UA, "Referer": e.get("imageVia", {}).get("url", src)})
            raw = urllib.request.urlopen(req, timeout=30).read()
            im = Image.open(io.BytesIO(raw))
            if im.mode in ("RGBA", "LA", "P"):
                im = im.convert("RGBA")
                bg = Image.new("RGB", im.size, (255, 255, 255))
                bg.paste(im, mask=im.split()[-1])
                im = bg
            else:
                im = im.convert("RGB")
            w = 600
            if im.width > w:
                im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
            q = 86
            while True:
                buf = io.BytesIO()
                im.save(buf, "JPEG", quality=q, optimize=True, progressive=True)
                if buf.tell() <= MAX_BYTES or q <= 50:
                    break
                q -= 6
            os.makedirs(os.path.dirname(out), exist_ok=True)
            open(out, "wb").write(buf.getvalue())
            print(f"OK   {out} {im.width}x{im.height} {buf.tell()} B q{q} <- {src}")
        except Exception as ex:  # noqa: BLE001 - report and carry on
            failed += 1
            print(f"FAIL {out} <- {src}: {ex}")
print(f"done, {failed} failed")
sys.exit(0)
