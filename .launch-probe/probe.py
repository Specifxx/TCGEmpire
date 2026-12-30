import json,time,urllib.request
UA={"User-Agent":"launch-gallery/1.0","Accept":"*/*"}
def go(u,js=False):
    time.sleep(1)
    try:
        r=urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=30); b=r.read(); print(r.status,r.headers.get("content-type"),len(b),r.geturl()); return b
    except Exception as e: print("ERR",e,u)
for u in ["https://www.gundam-gcg.com/robots.txt","https://en.onepiece-cardgame.com/robots.txt","https://api.lorcast.com/robots.txt"]:
    b=go(u); print((b or b"")[:400])
for u in ["https://en.onepiece-cardgame.com/images/cardlist/card/EB06-001.png","https://www.onepiece-cardgame.com/images/cardlist/card/EB06-001.png","https://asia-en.onepiece-cardgame.com/images/cardlist/card/EB06-001.png","https://en.onepiece-cardgame.com/images/cardlist/card/EB05-001.png",
"https://www.gundam-gcg.com/en/images/cards/card/GD07-001.webp","https://www.gundam-gcg.com/jp/images/cards/card/GD07-001.webp","https://www.gundam-gcg.com/en/images/cards/card/GD06-001.webp",
"https://tcgplayer-cdn.tcgplayer.com/product/735500_in_1000x1000.jpg","https://tcgplayer-cdn.tcgplayer.com/product/739898_in_1000x1000.jpg","https://tcgplayer-cdn.tcgplayer.com/product/735498_in_1000x1000.jpg","https://tcgplayer-cdn.tcgplayer.com/product/723486_in_1000x1000.jpg","https://en.onepiece-cardgame.com/products/boosters/eb06.php","https://www.gundam-gcg.com/en/products/gd07.html"]: go(u)
b=go("https://api.lorcast.com/v0/sets")
if b:
    s=json.loads(b)["results"]; print([(x["name"],x["code"],x["released_at"]) for x in s][-4:]+[(x["name"],x["code"]) for x in s if "Inkdark" in x["name"]])
    for x in s:
        if "Inkdark" in x["name"]:
            c=json.loads(go(f"https://api.lorcast.com/v0/sets/{x['id']}/cards")); print(len(c)); open(".launch-probe/lor.json","w").write(json.dumps(c))
for q in ["nau","nac","tnau"]:
    b=go(f"https://api.scryfall.com/cards/search?q=set%3A{q}&unique=prints&include_extras=true")
    if b: open(f".launch-probe/sf-{q}.json","wb").write(b); d=json.loads(b); print(q,d["total_cards"],[(c["name"],c["collector_number"],c.get("image_status")) for c in d["data"]])
