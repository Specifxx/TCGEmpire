"""The full-screen copy of every reveal-log card (2026-12-30, run by reveal-images.yml after fetch-reveal-images.py).

Card sites serve a revealed card about 744 px wide. The gallery's viewer opens it full screen, where that is soft on any
modern phone or monitor. So: fetch the picture again at its own size, enlarge it four times with Real-ESRGAN's small
general model, mix that with a plain enlargement, and save 1200 px wide as public/legacy-spoilers/hd/<name>.webp.

The MIX is the point. The model alone draws harder edges than the printed card has (it turned Lux's blue eyes black), so
only 55% of it is used: text and lines get crisp, colours and faces stay the card's own. Never raise it without looking at
faces and rules text by eye. A card that cannot be fetched is enlarged from our own 600 px copy instead. Never overwrites.
"""
import glob
import hashlib
import io
import json
import os
import sys
import urllib.request

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image

UA = "Mozilla/5.0 (compatible; RiftCompareRevealBot/1.0; +https://riftcompare.com)"
WEIGHTS = "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/"
FILES = {
    "realesr-general-x4v3.pth": "8dc7edb9ac80ccdc30c3a5dca6616509367f05fbc184ad95b731f05bece96292",
    "realesr-general-wdn-x4v3.pth": "1641f8c4464b9f097c9fdda5589273713f67cf59f3d909e0bd688f0cee269dca",
}
MODEL_SHARE = 0.55
WIDTH = 1200


class Net(nn.Module):
    """SRVGGNetCompact, 64 features, 32 layers, x4 (Real-ESRGAN, BSD-3-Clause)."""

    def __init__(self):
        super().__init__()
        body = [nn.Conv2d(3, 64, 3, 1, 1), nn.PReLU(64)]
        for _ in range(32):
            body += [nn.Conv2d(64, 64, 3, 1, 1), nn.PReLU(64)]
        body.append(nn.Conv2d(64, 48, 3, 1, 1))
        self.body = nn.ModuleList(body)
        self.up = nn.PixelShuffle(4)

    def forward(self, x):
        out = x
        for layer in self.body:
            out = layer(out)
        return self.up(out) + F.interpolate(x, scale_factor=4, mode="nearest")


def weights(name):
    raw = urllib.request.urlopen(WEIGHTS + name, timeout=60).read()
    if hashlib.sha256(raw).hexdigest() != FILES[name]:
        raise SystemExit(f"{name}: not the file we checked")
    return torch.load(io.BytesIO(raw), map_location="cpu", weights_only=True)["params"]


def model():
    a, b = (weights(n) for n in FILES)
    net = Net()
    net.load_state_dict({k: a[k] * 0.5 + b[k] * 0.5 for k in a})
    return net.eval()


def flat(im):
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGB", im.size, (12, 13, 16))
        bg.paste(im, mask=im.split()[-1])
        return bg
    return im.convert("RGB")


def original(entry, own):
    src = entry.get("imageFrom")
    if src:
        try:
            req = urllib.request.Request(src, headers={"User-Agent": UA, "Referer": entry.get("imageVia", {}).get("url", src)})
            im = flat(Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=30).read())))
            if im.width >= 600:
                return im
        except Exception as ex:  # noqa: BLE001 - our own copy will do
            print(f"note {src}: {ex}")
    return Image.open(own).convert("RGB")


def sharpen(net, im):
    if im.width > 900:  # already large: nothing to invent
        return im.resize((WIDTH, round(im.height * WIDTH / im.width)), Image.LANCZOS)
    x = torch.from_numpy(np.array(im)).permute(2, 0, 1)[None].float() / 255
    with torch.inference_mode():
        y = net(x)[0].clamp(0, 1)
    big = Image.fromarray((y.permute(1, 2, 0).numpy() * 255).round().astype("uint8"))
    out = Image.blend(im.resize(big.size, Image.LANCZOS), big, MODEL_SHARE)
    return out.resize((WIDTH, round(im.height * WIDTH / im.width)), Image.LANCZOS)


todo = []
for log in sorted(glob.glob("src/lib/reveals/*.json")):
    for e in json.load(open(log, encoding="utf-8")).get("entries", []):
        own = os.path.join("public", e.get("image", "").lstrip("/"))
        out = os.path.join(os.path.dirname(own), "hd", os.path.splitext(os.path.basename(own))[0] + ".webp")
        if e.get("image") and os.path.exists(own) and not os.path.exists(out):
            todo.append((e, own, out))
if not todo:
    print("no card needs a full-screen copy")
    sys.exit(0)
net = model()
for e, own, out in todo:
    im = sharpen(net, original(e, own))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    im.save(out, "WEBP", quality=82, method=6)
    print(f"OK   {out} {im.width}x{im.height} {os.path.getsize(out)} B")
