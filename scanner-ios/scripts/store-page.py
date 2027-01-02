"""Fills an app's page in App Store Connect: store-page.py <mtg|dex|rift> <folder of 1242x2688 screen pictures> [--draw <folder>]

Draws the store pictures (a line of text over each screen), then sends them with the texts of store/listings.json and attaches the newest
processed build. --draw only draws. It never submits, never publishes the privacy answers and touches only a version still being prepared.
Needs ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_P8 (secrets), Pillow, PyJWT and cryptography."""
import hashlib, io, json, os, sys, time, urllib.error, urllib.request
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
SIZE = (1242, 2688)  # the 6.5 inch iPhone, which the App Store also uses for the others
APPS = {
    "mtg": ("6855372126", "#3A2468", "#120A26", "#FFFFFF", [
        ("1-scan", "Scan a card,\nsee its price"), ("3-extra", "What is this deck\nmissing, and what\nwould it cost?"),
        ("2-collection", "What your cards\nare worth today"), ("5-card", "Every printing,\nevery finish"),
        ("7-prices", "This week's\nprice moves"), ("8-sealed", "Booster box prices\nacross the shops")]),
    "dex": ("6855372325", "#F7E3D3", "#F2C9B4", "#2A1610", [
        ("1-scan", "Scan a card,\nsee its price"), ("2-collection", "A binder that\nadds itself up"),
        ("3-extra", "See how close\neach set is"), ("5-card", "The exact printing,\npriced by finish"),
        ("7-prices", "What went up\nthis week"), ("8-sealed", "Booster box prices\nacross the shops")]),
    "rift": ("6855372405", "#14406B", "#081426", "#FFFFFF", [
        ("1-scan", "Scan a card,\nsee its shop price"), ("5-card", "Prices in six\nmarkets, each in its\nown currency"),
        ("2-collection", "What your\ncollection is worth"), ("3-extra", "Finish\nyour sets"),
        ("4-search", "Every version\nof every card"), ("8-sealed", "Booster boxes\nand decks too")]),
}


def draw(screen, words, top, bottom, ink):
    """Full-bleed colour, the words, and the phone's own screen running off the bottom."""
    w, h = SIZE
    page = Image.new("RGB", (1, h))
    a, b = (tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in (top, bottom))
    for y in range(h): page.putpixel((0, y), tuple(round(p + (q - p) * y / h) for p, q in zip(a, b)))
    page = page.resize(SIZE)
    d = ImageDraw.Draw(page)
    f = ImageFont.truetype(os.path.join(HERE, "../../assets/fonts/Inter-ExtraBold.ttf"), 118 if words.count("\n") < 2 else 104)
    d.multiline_text((w / 2, 130), words, font=f, fill=ink, anchor="ma", align="center", spacing=14)
    y = round(130 + d.multiline_textbbox((0, 0), words, font=f, spacing=14)[3] + 90)
    sw = 1020
    shot = Image.open(screen).convert("RGB"); shot = shot.resize((sw, round(shot.height * sw / shot.width)), Image.LANCZOS)
    def rounded(size, r):
        m = Image.new("L", (size[0] * 2, size[1] * 2)); ImageDraw.Draw(m).rounded_rectangle((0, 0, size[0] * 2, size[1] * 2), r * 2, fill=255)
        return m.resize(size, Image.LANCZOS)
    rim = 16; x = (w - sw) // 2; frame = (sw + rim * 2, shot.height + rim * 2)
    page.paste(Image.new("RGB", frame, "#0B0B0F"), (x - rim, y - rim), rounded(frame, 120))
    page.paste(shot, (x, y), rounded(shot.size, 104))
    return page


def main():
    site, folder = sys.argv[1:3]
    app, top, bottom, ink, screens = APPS[site]
    pictures = []
    for n, (name, words) in enumerate(screens, 1):
        b = io.BytesIO(); draw(f"{folder}/{name}.png" if os.path.exists(f"{folder}/{name}.png") else f"{folder}/{name}.jpg", words, top, bottom, ink).save(b, "PNG")
        pictures.append((f"{n}-{name[2:]}.png", b.getvalue()))
    if "--draw" in sys.argv:
        out = sys.argv[sys.argv.index("--draw") + 1]; os.makedirs(out, exist_ok=True)
        for name, data in pictures: open(f"{out}/{name}", "wb").write(data)
        return
    import jwt
    key = os.environ["ASC_KEY_P8"]

    def call(method, path, body=None):
        now = int(time.time())
        token = jwt.encode({"iss": os.environ["ASC_ISSUER_ID"], "iat": now, "exp": now + 600, "aud": "appstoreconnect-v1"}, key, "ES256", {"kid": os.environ["ASC_KEY_ID"]})
        r = urllib.request.Request("https://api.appstoreconnect.apple.com" + path, method=method, data=None if body is None else json.dumps(body).encode(),
                                   headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(r, timeout=60) as a: t = a.read()
        except urllib.error.HTTPError as e:
            sys.exit(f"{method} {path}: {e.code} " + "; ".join(x.get("detail", "") for x in json.loads(e.read() or b"{}").get("errors", [])))
        return json.loads(t) if t else {}

    version = next((v for v in call("GET", f"/v1/apps/{app}/appStoreVersions?filter[platform]=IOS&limit=10")["data"]
                    if v["attributes"]["appStoreState"] in ("PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED")), None)
    if not version: sys.exit("No version is being prepared, so there is nothing to fill in")
    words = json.load(open(os.path.join(HERE, "../store/listings.json"), encoding="utf-8"))[site]
    page = next(l for l in call("GET", f"/v1/appStoreVersions/{version['id']}/appStoreVersionLocalizations")["data"] if l["attributes"]["locale"] == "en-US")
    call("PATCH", f"/v1/appStoreVersionLocalizations/{page['id']}", {"data": {"type": "appStoreVersionLocalizations", "id": page["id"], "attributes": {
        "description": words["description"], "keywords": words["keywords"], "promotionalText": words["promo"]}}})
    print("texts sent")

    kind = "APP_IPHONE_65"
    sets = call("GET", f"/v1/appStoreVersionLocalizations/{page['id']}/appScreenshotSets?limit=50")["data"]
    shelf = next((s for s in sets if s["attributes"]["screenshotDisplayType"] == kind), None) or call("POST", "/v1/appScreenshotSets", {"data": {
        "type": "appScreenshotSets", "attributes": {"screenshotDisplayType": kind},
        "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": page["id"]}}}}})["data"]
    for old in call("GET", f"/v1/appScreenshotSets/{shelf['id']}/appScreenshots?limit=50")["data"]: call("DELETE", f"/v1/appScreenshots/{old['id']}")
    sent = []
    for name, data in pictures:
        shot = call("POST", "/v1/appScreenshots", {"data": {"type": "appScreenshots", "attributes": {"fileName": name, "fileSize": len(data)},
                    "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": shelf["id"]}}}}})["data"]
        for op in shot["attributes"]["uploadOperations"]:
            urllib.request.urlopen(urllib.request.Request(op["url"], method=op["method"], data=data[op["offset"]:op["offset"] + op["length"]],
                                   headers={h["name"]: h["value"] for h in op["requestHeaders"]}), timeout=120).read()
        call("PATCH", f"/v1/appScreenshots/{shot['id']}", {"data": {"type": "appScreenshots", "id": shot["id"], "attributes": {
            "uploaded": True, "sourceFileChecksum": hashlib.md5(data).hexdigest()}}})
        sent.append(shot["id"])
    for _ in range(30):
        states = [call("GET", f"/v1/appScreenshots/{i}")["data"]["attributes"]["assetDeliveryState"] for i in sent]
        if all(s["state"] in ("COMPLETE", "FAILED") for s in states): break
        time.sleep(5)
    print("pictures:", [s["state"] for s in states], [s["errors"] for s in states if s.get("errors")])

    builds = call("GET", f"/v1/builds?filter[app]={app}&filter[processingState]=VALID&filter[expired]=false&sort=-uploadedDate&limit=1")["data"]
    if builds:
        call("PATCH", f"/v1/appStoreVersions/{version['id']}/relationships/build", {"data": {"type": "builds", "id": builds[0]["id"]}})
        print("build attached:", builds[0]["attributes"]["version"])
    else: print("no processed build yet")
    if any(s["state"] != "COMPLETE" for s in states): sys.exit("Not every picture was accepted")


main()
