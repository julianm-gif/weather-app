"""Generate the PWA app icons (sun + cloud + raindrops on the brand gradient).

No external services: drawn with Pillow, supersampled 4x then downsampled (LANCZOS)
for smooth edges. Run:  python tools/make_icons.py
Outputs into assets/icons/: icon-192.png, icon-512.png, icon-180.png, maskable-512.png
"""
import math
import os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "icons")
C1 = (74, 144, 226)   # #4a90e2 top-left
C2 = (21, 40, 122)    # #15287a bottom-right
SUN = (255, 209, 102)
WHITE = (255, 255, 255)
RAIN = (176, 222, 255)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(size):
    g = Image.new("RGB", (256, 256))
    px = g.load()
    for y in range(256):
        for x in range(256):
            px[x, y] = lerp(C1, C2, (x + y) / 510)
    return g.resize((size, size), Image.BILINEAR)


def draw_icon(out_size, pad=0.08, scale=4):
    S = out_size * scale
    img = gradient(S).convert("RGBA")
    d = ImageDraw.Draw(img)
    ox = S * pad
    s = S * (1 - 2 * pad)
    U = lambda u: ox + u * s

    # sun (disc + rays), upper-left
    scx, scy, sr = U(0.34), U(0.36), s * 0.115
    for i in range(8):
        a = i * math.pi / 4
        r1, r2 = sr * 1.5, sr * 2.05
        d.line(
            [scx + math.cos(a) * r1, scy + math.sin(a) * r1,
             scx + math.cos(a) * r2, scy + math.sin(a) * r2],
            fill=SUN, width=int(s * 0.03),
        )
    d.ellipse([scx - sr, scy - sr, scx + sr, scy + sr], fill=SUN)

    # cloud (overlapping discs + rounded base), white
    cy = U(0.60)
    def circ(cx, cyy, r):
        d.ellipse([cx - r, cyy - r, cx + r, cyy + r], fill=WHITE)
    circ(U(0.40), cy, s * 0.12)
    circ(U(0.56), cy - s * 0.06, s * 0.16)
    circ(U(0.70), cy, s * 0.12)
    d.rounded_rectangle([U(0.40), cy - s * 0.02, U(0.70), cy + s * 0.13], radius=s * 0.07, fill=WHITE)

    # raindrops, light blue
    for u in (0.46, 0.57, 0.68):
        rx, ry = U(u), U(0.80)
        d.line([rx, ry, rx - s * 0.02, ry + s * 0.075], fill=RAIN, width=int(s * 0.032))

    return img.resize((out_size, out_size), Image.LANCZOS)


def main():
    os.makedirs(OUT, exist_ok=True)
    draw_icon(512, pad=0.08).save(os.path.join(OUT, "icon-512.png"))
    draw_icon(192, pad=0.08).save(os.path.join(OUT, "icon-192.png"))
    # apple-touch-icon: opaque RGB, iOS applies its own rounded mask
    draw_icon(180, pad=0.08).convert("RGB").save(os.path.join(OUT, "icon-180.png"))
    # maskable: extra padding so the glyph stays inside the safe zone
    draw_icon(512, pad=0.18).save(os.path.join(OUT, "maskable-512.png"))
    for f in ("icon-512.png", "icon-192.png", "icon-180.png", "maskable-512.png"):
        p = os.path.join(OUT, f)
        print(f, os.path.getsize(p), "bytes")


if __name__ == "__main__":
    main()
