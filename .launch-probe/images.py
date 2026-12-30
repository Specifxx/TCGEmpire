import io,json,urllib.request
from PIL import Image
UA="Mozilla/5.0 (compatible; RiftCompareRevealBot/1.0; +https://riftcompare.com)"
def get(u):
    return urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":UA,"Accept":"*/*"}),timeout=30)
def size(u):
    try:
        b=get(u).read(); im=Image.open(io.BytesIO(b)); print("IMG",im.size,len(b),u)
    except Exception as e: print("ERR",u,e)
for e in json.load(open("src/lib/reveals/legacy-reveals.json"))["entries"]: size(e["imageFrom"])
size("https://tcgplayer-cdn.tcgplayer.com/product/733515_in_1000x1000.jpg")
size("https://tcgplayer-cdn.tcgplayer.com/product/733515_1000w.jpg")
for u in ["https://api.scryfall.com/sets","https://api.lorcast.com/v0/sets","https://db.ygoprodeck.com/api/v7/cardsets.php"]:
    try:
        t=json.load(get(u)); L=t.get("data") or t.get("results") if isinstance(t,dict) else t
        for s in L:
            n=(s.get("name") or s.get("set_name") or "")
            if any(k in n.lower() for k in ("nauctis","inkdark","immortal phoenix")): print("SET",json.dumps(s))
    except Exception as e: print("ERR",u,e)
for u in ["https://en.onepiece-cardgame.com/cardlist/?series=569206","https://www.gundam-gcg.com/en/cards/index.php","https://www.gundam-gcg.com/en/products/gd07.html","https://en.onepiece-cardgame.com/products/boosters/eb06.php","https://en.onepiece-cardgame.com/robots.txt","https://www.gundam-gcg.com/robots.txt","https://www.gundam-gcg.com/en/news/","https://playriftbound.com/en-us/card-gallery/"]:
    try:
        b=get(u).read().decode("utf8","ignore"); import re
        print("PAGE",len(b),u,"GD07:",len(set(re.findall(r"GD07-\d+",b))),"EB06:",len(set(re.findall(r"EB06-\d+",b))),"LGC:",len(set(re.findall(r"LGC-\d+",b))), re.findall(r'value="(\d+)"[^>]*>[^<]*(?:EB-?06|GD07|EAST BLUE)[^<]*',b)[:3])
        if u.endswith("robots.txt"): print(b[:600])
    except Exception as e: print("ERR",u,e)
