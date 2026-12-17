# Writes the partner kit banners (public/partners/banners/<site>-<w>x<h>.svg). Text and shapes only:
# no publisher logos, card art or store marks. Run: python3 scripts/partner-banners.py
import os
SITES = {
  "rift": ("RiftCompare", "Riftbound", "#1ea65c"),
  "dex": ("DexCompare", "Pokémon", "#e3350d"),
  "mtg": ("MTG Compare", "Magic", "#7c3aed"),
  "op": ("OP Compare", "One Piece", "#d33a2c"),
  "tcgprices": ("TCG Prices", "every TCG", "#2457e0"),
}
SIZES = [(728, 90), (300, 250), (320, 100)]
FONT = "font-family=\"Inter,Arial,Helvetica,sans-serif\""
out = os.path.join(os.path.dirname(__file__), "..", "public", "partners", "banners")
os.makedirs(out, exist_ok=True)
def esc(s): return s.replace("&", "&amp;")
for key, (name, game, color) in SITES.items():
  for w, h in SIZES:
    head = f"Compare {esc(game)} prices across every store"
    if w == 728:
      body = f'''<text x="24" y="38" {FONT} font-size="22" font-weight="800" fill="#fff">{esc(name)}</text>
<text x="24" y="66" {FONT} font-size="16" fill="#c9d1dc">{head}</text>
<rect x="540" y="25" width="164" height="40" rx="10" fill="{color}"/>
<text x="622" y="51" {FONT} font-size="15" font-weight="800" fill="#fff" text-anchor="middle">Find the cheapest →</text>'''
    elif w == 300:
      body = f'''<text x="24" y="58" {FONT} font-size="26" font-weight="800" fill="#fff">{esc(name)}</text>
<text x="24" y="98" {FONT} font-size="17" fill="#c9d1dc">Compare {esc(game)}</text>
<text x="24" y="122" {FONT} font-size="17" fill="#c9d1dc">prices across every store,</text>
<text x="24" y="146" {FONT} font-size="17" fill="#c9d1dc">in your own currency.</text>
<rect x="24" y="178" width="252" height="46" rx="12" fill="{color}"/>
<text x="150" y="207" {FONT} font-size="17" font-weight="800" fill="#fff" text-anchor="middle">Find the cheapest →</text>'''
    else:
      body = f'''<text x="16" y="36" {FONT} font-size="20" font-weight="800" fill="#fff">{esc(name)}</text>
<text x="16" y="60" {FONT} font-size="13" fill="#c9d1dc">{head}</text>
<text x="16" y="84" {FONT} font-size="13" font-weight="800" fill="{color}">Find the cheapest →</text>'''
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img" aria-label="{esc(name)}: {head}">
<rect width="{w}" height="{h}" rx="12" fill="#0f1623"/>
<rect x="0" y="0" width="6" height="{h}" fill="{color}"/>
{body}
</svg>
'''
    open(os.path.join(out, f"{key}-{w}x{h}.svg"), "w").write(svg)
print("ok")
