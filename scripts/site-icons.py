"""Website home-screen + notification icons, from the owner's logo.

    python3 scripts/site-icons.py

Source: scripts/passport-icon/cg-logo-hand.png (black line art on white).
Writes public/icons/: icon-192, icon-512, icon-maskable-512, apple-touch-icon (180),
and badge-96 (Android's small status-bar icon: white hand on transparent).
The line art is recoloured cream on the site's dark green, thickened a little at
small sizes so the lines don't fade away.
"""
from pathlib import Path
from PIL import Image, ImageFilter, ImageOps

HERE = Path(__file__).parent
SRC = HERE / "passport-icon" / "cg-logo-hand.png"
OUT = HERE.parent / "public" / "icons"
BG = (26, 31, 23)       # #1A1F17, the site background
INK = (237, 230, 214)   # cream

logo = Image.open(SRC).convert("L")
mask_full = ImageOps.invert(logo)  # lines white


def thicken(mask, size, logo_px):
    # Lines are ~3px at 1000px; keep them around 1px+ at the final size.
    scale = logo_px / 1000
    grow = max(0, round(1.2 / scale) - 3)
    if grow >= 3:
        k = grow if grow % 2 else grow + 1
        mask = mask.filter(ImageFilter.MaxFilter(min(k, 9)))
    return mask


def icon(size, logo_frac, mask=mask_full, bg=BG, ink=INK):
    logo_px = round(size * logo_frac)
    m = thicken(mask, size, logo_px).resize((logo_px, logo_px), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), bg + (255,) if bg else (0, 0, 0, 0))
    color = Image.new("RGBA", (logo_px, logo_px), ink + (255,))
    off = ((size - logo_px) // 2, (size - logo_px) // 2 + round(size * 0.02))
    canvas.paste(color, off, m)
    return canvas


OUT.mkdir(parents=True, exist_ok=True)
icon(512, 0.92).save(OUT / "icon-512.png")
icon(192, 0.94).save(OUT / "icon-192.png")
icon(180, 0.94).convert("RGB").save(OUT / "apple-touch-icon.png")
icon(512, 0.72).save(OUT / "icon-maskable-512.png")  # inside the 80% safe zone

# Badge: the hand alone, white on transparent.
hand = mask_full.crop((255, 405, 755, 905))
b = thicken(hand, 96, 96).resize((84, 84), Image.LANCZOS)
badge = Image.new("RGBA", (96, 96), (0, 0, 0, 0))
badge.paste(Image.new("RGBA", (84, 84), (255, 255, 255, 255)), (6, 6), b)
badge.save(OUT / "badge-96.png")
print("wrote", sorted(p.name for p in OUT.iterdir()))
