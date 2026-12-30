import json,re,time,urllib.request
UA={"User-Agent":"launch-gallery/1.0"}
def get(u):
    time.sleep(.3); return json.load(urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=60))["results"]
W={1:"Nauctis",68:"East Blue|EB-?06|OP-?19",85:"Aura Seeker|Flowing|M7",3:"Flowing Fists|Pokemon Day 2027",71:"Inkdark",86:"Blazing Fist|GD-?07|ST-?1[4-9]",2:"Immortal Phoenix|Maze of Machines",62:"Outbreak",79:"Legacy of Skywalker|Skywalker",89:"Legacy|Proving"}
out={}
for c,rx in W.items():
    gs=get(f"https://tcgcsv.com/tcgplayer/{c}/groups")
    hit=[g for g in gs if re.search(rx,g["name"]+" "+(g.get("abbreviation") or ""),re.I)]
    print(c,[(g["groupId"],g["name"],g.get("abbreviation"),g["publishedOn"][:10]) for g in hit], "newest:",[(g["groupId"],g["name"],g["publishedOn"][:10]) for g in sorted(gs,key=lambda g:g["publishedOn"])[-5:]])
    for g in hit:
        if g["publishedOn"]<"2026-11": continue
        out[f"{c}/{g['groupId']}"]={"group":g,"products":get(f"https://tcgcsv.com/tcgplayer/{c}/{g['groupId']}/products")}
json.dump(out,open(".launch-probe/out.json","w"))
