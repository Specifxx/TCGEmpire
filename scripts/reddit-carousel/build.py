#!/usr/bin/env python3
"""Reddit price carousel (Riftbound first): real sealed prices -> 1080x1350 slides.

Usage: python3 -I scripts/reddit-carousel/build.py <repo-root> <out-dir> [--sets RAD,OGN,VEN,UNL]
Writes <out-dir>/slide-N.html (and manifest.json). Render PNGs with render.mjs.

Data (all real, from the repo's own public files):
  data/public/sealed-listings.json   today's store listings (US market, in stock)
  data/price-history/sealed/*.json   daily cheapest in-stock price per product group, per market

Rules: TCGplayer, eBay and Amazon rows are never a store, so they never set a
"cheapest" figure. A tile needs 2+ in-stock US stores. No sold counts exist
for sealed product in our data, so none is shown.
"""
import glob, html, json, os, statistics, sys
from datetime import date, timedelta

NON_STORE = {"tcgplayer", "ebay", "amazon"}
SET_NAMES = {"OGN": "Origins", "SFD": "Spiritforged", "UNL": "Unleashed", "VEN": "Vendetta",
             "RAD": "Radiance", "LGC": "Legacy", "REC": "The Reckoning"}
ACCENT, GOOD, BAD = "#34d17e", "#34d17e", "#ff6b6b"
MARKET = "US"

def usd(cents):
    return f"${cents/100:,.2f}"

def load(root):
    rows = json.load(open(os.path.join(root, "data/public/sealed-listings.json")))
    hist = {}
    for f in glob.glob(os.path.join(root, "data/price-history/sealed/*.json")):
        d = json.load(open(f))
        hist[d["day"]] = d["prices"]
    return rows, hist

def store_prices(rows, product_type, set_code):
    pr = []
    for r in rows:
        if (r["productType"] != product_type or r["setCode"] != set_code or r["country"] != MARKET
                or not r["inStock"] or r["retailer"].lower() in NON_STORE):
            continue
        if r["priceCents"] >= 99999:  # placeholder prices (99999 / 999900) are never shown
            continue
        pr.append(r["priceCents"])
    pr.sort()
    return pr

def series(hist, group, today, days_back):
    out = []
    for k in days_back:
        d = (today - timedelta(days=k)).isoformat()
        v = hist.get(d, {}).get(group, {}).get(MARKET)
        out.append((d, v))
    return out

def line_svg(points, w=900, h=300):
    vals = [v for _, v in points if v]
    lo, hi = min(vals) * 0.97, max(vals) * 1.03
    xs = [60 + i * (w - 120) / (len(points) - 1) for i in range(len(points))]
    def y(v): return 40 + (hi - v) / (hi - lo) * (h - 80)
    coords = [(xs[i], y(v)) for i, (_, v) in enumerate(points) if v]
    poly = " ".join(f"{x:.1f},{yy:.1f}" for x, yy in coords)
    dots = "".join(f'<circle cx="{x:.1f}" cy="{yy:.1f}" r="9" fill="{ACCENT}"/>'
                   f'<text x="{x:.1f}" y="{yy-22:.1f}" text-anchor="middle" class="lbl">{usd(v)}</text>'
                   for (x, yy), (_, v) in zip(coords, [p for p in points if p[1]]))
    labels = "".join(f'<text x="{xs[i]:.1f}" y="{h+5}" text-anchor="middle" class="axis">'
                     f'{"Today" if i == len(points)-1 else "-%dd" % (7*(len(points)-1-i))}</text>'
                     for i in range(len(points)))
    return (f'<svg viewBox="0 0 {w} {h+20}" width="100%">'
            f'<polyline points="{poly}" fill="none" stroke="{ACCENT}" stroke-width="6" stroke-linejoin="round"/>'
            f'{dots}{labels}</svg>')

CSS = """
*{box-sizing:border-box;margin:0;padding:0}
body{width:1080px;height:1350px;background:radial-gradient(120% 80% at 50% 0%,#2a1d12 0%,#0c0d10 60%,#07080a 100%);
 color:#f4f1ea;font-family:Inter,Arial,Helvetica,sans-serif;padding:64px 72px;position:relative;overflow:hidden}
.brand{display:flex;justify-content:space-between;align-items:center;font-size:24px;letter-spacing:.14em;color:#b9b2a3;text-transform:uppercase}
.brand b{color:#f4f1ea;letter-spacing:.06em}
h1{font-size:76px;line-height:1.02;font-weight:900;margin-top:40px;letter-spacing:-.01em}
.sub{font-size:28px;color:#b9b2a3;margin-top:14px}
.tiles{display:flex;gap:28px;margin-top:44px}
.tile{flex:1;border:2px solid #4a3a26;border-radius:22px;padding:28px 30px;background:rgba(10,10,12,.55)}
.tile.case{border-color:#8a2b1f}
.tk{font-size:22px;letter-spacing:.14em;color:#b9b2a3;text-transform:uppercase}
.price{font-size:96px;font-weight:900;margin-top:10px;font-variant-numeric:tabular-nums}
.chg{font-size:26px;margin-top:8px;font-weight:700}
.note{font-size:22px;color:#b9b2a3;margin-top:8px}
.chart{margin-top:40px;border-radius:22px;background:rgba(10,10,12,.55);padding:26px 26px 14px;border:2px solid #2a2114}
.chart h3{font-size:24px;letter-spacing:.14em;text-transform:uppercase;color:#b9b2a3;font-weight:600}
.lbl{font-size:24px;font-weight:700;fill:#f4f1ea}
.axis{font-size:20px;fill:#b9b2a3}
.foot{position:absolute;left:72px;right:72px;bottom:56px;font-size:20px;line-height:1.4;color:#9a9385;border-top:2px solid #2a2114;padding-top:18px}
table{width:100%;border-collapse:collapse;margin-top:44px;font-size:30px}
th{text-align:left;font-size:20px;letter-spacing:.12em;text-transform:uppercase;color:#b9b2a3;padding:10px 12px;border-bottom:2px solid #4a3a26;font-weight:600}
td{padding:16px 12px;border-bottom:1px solid #2a2114;font-variant-numeric:tabular-nums}
td.num{text-align:right}
.up{color:#34d17e}.down{color:#ff6b6b}.flat{color:#b9b2a3}
"""

BRAND = "<b>RiftCompare</b> · Riftbound sealed"
WEEK = "Week to 7 Dec 2026"

def page(body, footer):
    return (f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>'
            f'<div class="brand"><span>{BRAND}</span><span>{WEEK}</span></div>'
            f'{body}<div class="foot">{footer}</div></body></html>')

FOOT = ("Source: the cheapest in-stock US store price we track for each product, daily. "
        "TCGplayer, eBay and Amazon are not counted as stores. Sold counts are not tracked for sealed. "
        "Unofficial fan site, not affiliated with Riot Games.")

def pct(now, then):
    if not now or not then: return None
    return (now - then) / then * 100

MOVE_CAP = 25  # a 7-day move above this is one store's listing, not the market: say so, don't print it

def bar(p):
    """Signed 7-day change as text plus a bar scaled to MOVE_CAP (over the cap: text only, no bar)."""
    if p is None or abs(p) > MOVE_CAP: return "n/a"
    w = min(abs(p) / MOVE_CAP, 1) * 120
    col = "#34d17e" if p >= 0 else "#ff6b6b"
    side = f'<span style="display:inline-block;width:120px;height:14px;background:#1a1812;vertical-align:middle;margin-left:12px;position:relative"><span style="position:absolute;top:0;{"left:60px" if p>=0 else "right:60px"};width:{w/2:.0f}px;height:14px;background:{col}"></span></span>'
    return f'{p:+.1f}%{side}'

def arrow(p):
    if p is None: return "n/a", "flat"
    if abs(p) > MOVE_CAP: return "moved sharply, checking", "flat"
    if abs(p) < 0.05: return "no change", "flat"
    return (("▲ " if p > 0 else "▼ ") + f"{abs(p):.1f}% vs last week"), ("up" if p > 0 else "down")

def build(root, out, sets):
    rows, hist = load(root)
    today = max(hist)
    today_d = date.fromisoformat(today)
    slides, manifest = [], []

    # Slide 1: summary of all sets (ranked by US stores in stock today)
    summ = []
    for s in SET_NAMES:
        pr = store_prices(rows, "Booster Box", s)
        if len(pr) < 2: continue
        now = series(hist, f"{s}|Booster Box", today_d, [0])[0][1]
        then = series(hist, f"{s}|Booster Box", today_d, [7])[0][1]
        summ.append(dict(code=s, name=SET_NAMES[s], box=pr[0], stores=len(pr), chg=pct(now, then)))
    summ.sort(key=lambda x: -x["stores"])
    shown = [x for x in summ if x["code"] in sets] if sets else summ[:5]
    trs = "".join(
        f'<tr><td>{html.escape(x["name"])} <span style="color:#9a9385;font-size:22px">{x["code"]}</span></td>'
        f'<td class="num">{usd(x["box"])}</td>'
        f'<td class="num {arrow(x["chg"])[1]}">{bar(x["chg"])}</td>'
        f'<td class="num">{x["stores"]}</td></tr>' for x in shown)
    body = (f'<h1>Riftbound booster boxes</h1><p class="sub">Cheapest in-stock US box, change over 7 days, '
            f'and how many US stores have it in stock</p>'
            f'<table><tr><th>Set</th><th class="num">Cheapest box</th><th class="num">7 days</th>'
            f'<th class="num">Stores</th></tr>{trs}</table>'
            f'<p class="sub" style="margin-top:44px">Swipe for each set →</p>')
    slides.append(page(body, FOOT))

    # One slide per set
    for x in shown[:4] if sets else shown[:4]:
        s = x["code"]
        pr = store_prices(rows, "Booster Box", s)
        now = series(hist, f"{s}|Booster Box", today_d, [0])[0][1]
        then = series(hist, f"{s}|Booster Box", today_d, [7])[0][1]
        a_txt, a_cls = arrow(pct(now, then))
        case = store_prices(rows, "Booster Case", s)
        case_tile = ""
        if len(case) >= 2 and case[0] > 0:
            per = case[0] / 6
            case_tile = (f'<div class="tile case"><div class="tk">Case of 6</div>'
                         f'<div class="price">{usd(case[0])}</div>'
                         f'<div class="note">{usd(per)} a box · {len(case)} US stores</div></div>')
        else:
            case_tile = ('<div class="tile case"><div class="tk">Case of 6</div>'
                         '<div class="note" style="margin-top:22px">Fewer than 2 US stores have a case in stock today</div></div>')
        pts = series(hist, f"{s}|Booster Box", today_d, [21, 14, 7, 0])
        body = (f'<h1>{html.escape(x["name"])} <span style="color:#b9b2a3;font-weight:600">{s}</span></h1>'
                f'<div class="tiles"><div class="tile"><div class="tk">Booster box</div>'
                f'<div class="price">{usd(pr[0])}</div>'
                f'<div class="chg {a_cls}">{a_txt}</div>'
                f'<div class="note">cheapest of {len(pr)} US stores</div></div>{case_tile}</div>'
                f'<div class="chart"><h3>Last 4 weeks, cheapest US box</h3>{line_svg(pts)}</div>')
        slides.append(page(body, FOOT))
        manifest.append(dict(set=s, name=x["name"], box_cents=pr[0], stores=len(pr),
                             week_pct=pct(now, then), case_cents=case[0] if len(case) >= 2 else None))

    os.makedirs(out, exist_ok=True)
    for i, h in enumerate(slides, 1):
        open(os.path.join(out, f"slide-{i}.html"), "w").write(h)
    json.dump(dict(asof=today, slides=len(slides), sets=manifest), open(os.path.join(out, "manifest.json"), "w"), indent=2)
    print(f"wrote {len(slides)} slides for {today} to {out}")


# ---- DexCompare (Pokemon) source: CompareEmpire/apps/dexcompare-sealed/data ----
DEX_SKIP = {"tcgplayer", "ebay", "amazon"}

def build_dex(app, out, n_sets):
    global BRAND, FOOT
    BRAND = "<b>DexCompare</b> · Pokémon sealed"
    FOOT = FOOT.replace("Unofficial fan site, not affiliated with Riot Games.", "Unofficial fan site, not affiliated with the game publisher.")
    d = lambda f: json.load(open(os.path.join(app, "data/public", f)))
    prods = {p["id"]: p for p in d("products.json")}
    ph = d("price-history.json")
    through = ph["through"]
    series = ph["series"].get(MARKET, {})
    demand = json.load(open(os.path.join(app, "data/demand.json")))["clicks"]
    by = {}
    for o in d("offers.json"):
        if o["market"] != MARKET or not o.get("inStock") or o["store"] in DEX_SKIP or o["priceCents"] >= 99999:
            continue
        by.setdefault(o["productId"], []).append(o["priceCents"])
    def at(slug, day):
        v = None
        for pt in series.get(slug, []):
            if pt[0] <= day: v = pt
            else: break
        return v
    rows = []
    for pid, pr in by.items():
        p = prods.get(pid)
        if not p or p["productType"] not in ("Booster Box",) or len(pr) < 2: continue
        pr.sort()
        clicks7 = demand.get(p["slug"], [0, 0])[1]
        now, wk = at(p["slug"], through), at(p["slug"], through - 7)
        rows.append(dict(name=p["name"], slug=p["slug"], clicks7=clicks7, box=pr[0], stores=len(pr),
                         chg=pct(now[1] if now else None, wk[1] if wk else None), through=through,
                         series=[at(p["slug"], through - k) for k in (21, 14, 7, 0)]))
    rows.sort(key=lambda r: (-r["clicks7"], -r["stores"]))
    top = rows[:n_sets]
    ob = lambda r: f"{r['name']}"
    trs = "".join(
        f'<tr><td>{html.escape(r["name"])}</td><td class="num">{usd(r["box"])}</td>'
        f'<td class="num {arrow(r["chg"])[1]}">{bar(r["chg"])}</td>'
        f'<td class="num">{r["stores"]}</td><td class="num">{r["clicks7"]}</td></tr>' for r in top)
    body = (f'<h1>Pokémon booster boxes</h1><p class="sub">Hottest boxes this week by buy clicks: cheapest in-stock US store price, '
            f'7-day change, stores in stock</p>'
            f'<table><tr><th>Box</th><th class="num">Cheapest</th><th class="num">7 days</th>'
            f'<th class="num">Stores</th><th class="num">Buy clicks</th></tr>{trs}</table>')
    slides = [page(body, FOOT)]
    manifest = []
    for r in top:
        a_txt, a_cls = arrow(r["chg"])
        body = (f'<h1>{html.escape(r["name"])}</h1>'
                f'<div class="tiles"><div class="tile"><div class="tk">Booster box</div>'
                f'<div class="price">{usd(r["box"])}</div>'
                f'<div class="chg {a_cls}">{a_txt}</div>'
                f'<div class="note">cheapest of {r["stores"]} US stores</div></div>'
                f'<div class="tile"><div class="tk">Buy clicks, 7 days</div>'
                f'<div class="price">{r["clicks7"]}</div>'
                f'<div class="note">our own count, this site, last 7 days</div></div></div>'
                f'<div class="chart"><h3>Last 4 weeks, cheapest US box</h3>{line_svg([(lbl, x[1] if x else None) for lbl, x in zip(["-21d","-14d","-7d","Today"], r["series"])])}</div>')
        slides.append(page(body.replace("Riftbound", "Pokémon"), FOOT))
        manifest.append(dict(name=r["name"], slug=r["slug"], box_cents=r["box"], stores=r["stores"], week_pct=r["chg"], clicks7=r["clicks7"]))
    os.makedirs(out, exist_ok=True)
    for i, h in enumerate(slides, 1):
        open(os.path.join(out, f"slide-{i}.html"), "w").write(h)
    json.dump(dict(asof=(date(1970,1,1)+timedelta(days=through)).isoformat(), slides=len(slides), products=manifest), open(os.path.join(out, "manifest.json"), "w"), indent=2)
    print(f"wrote {len(slides)} slides (Dex, {(date(1970,1,1)+timedelta(days=through)).isoformat()}) to {out}")

if __name__ == "__main__":
    if sys.argv[1] == "--dex":  # --dex <app dir> <out dir> [N]
        build_dex(sys.argv[2], sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else 4)
        sys.exit(0)
    root, out = sys.argv[1], sys.argv[2]
    sets = None
    if "--sets" in sys.argv:
        sets = sys.argv[sys.argv.index("--sets") + 1].split(",")
    build(root, out, sets)
