"""Chrono Player icon set. Draws with Pillow at 4x and downsamples, so output is crisp
and identical wherever the same Pillow version runs. Palette from src/ui/tokens.ts."""
import math, sys, os
from PIL import Image, ImageDraw

INK = (0, 0, 0, 255)
ACCENT = (140, 200, 255, 255)   # C.accent #8CC8FF
FG = (238, 242, 246, 255)       # C.fg #EEF2F6
WHITE = (255, 255, 255, 255)
SS = 4


TRACK = (33, 35, 39, 255)       # C.s3 #212327


def ring_poly(c, r, w, a0, a1, n=360):
    """Annular sector as one polygon (degrees, clockwise from 3 o'clock, y down)."""
    out, inn = [], []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        out.append((c + (r + w / 2) * math.cos(a), c + (r + w / 2) * math.sin(a)))
        inn.append((c + (r - w / 2) * math.cos(a), c + (r - w / 2) * math.sin(a)))
    return out + inn[::-1]


def rounded_triangle(d, pts, rr, fill):
    """Minkowski sum of the triangle shrunk about its incentre with a disk of radius rr."""
    (ax, ay), (bx, by), (cx, cy) = pts
    la = math.dist(pts[1], pts[2]); lb = math.dist(pts[0], pts[2]); lc = math.dist(pts[0], pts[1])
    p = la + lb + lc
    ix, iy = (la * ax + lb * bx + lc * cx) / p, (la * ay + lb * by + lc * cy) / p
    s = p / 2
    area = abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2
    k = (area / s - rr) / (area / s)
    q = [(ix + (x - ix) * k, iy + (y - iy) * k) for x, y in pts]
    d.polygon(q, fill=fill)
    for i in range(3):
        (x0, y0), (x1, y1) = q[i], q[(i + 1) % 3]
        L = math.dist(q[i], q[(i + 1) % 3])
        nx, ny = -(y1 - y0) / L * rr, (x1 - x0) / L * rr
        d.polygon([(x0 + nx, y0 + ny), (x1 + nx, y1 + ny), (x1 - nx, y1 - ny), (x0 - nx, y0 - ny)], fill=fill)
        d.ellipse([x0 - rr, y0 - rr, x0 + rr, y0 + rr], fill=fill)


def glyph(size, scale, ring, play, bg=None, track=TRACK):
    """Resume ring: dim full track, accent progress arc with round caps, play triangle."""
    S = size * SS
    im = Image.new('RGBA', (S, S), bg if bg else (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = S / 2
    r = 0.31 * S * scale
    w = 0.07 * S * scale
    if track:
        d.polygon(ring_poly(c, r, w, 0, 360), fill=track)
    a0, a1 = -90, -90 + 280
    d.polygon(ring_poly(c, r, w, a0, a1), fill=ring)
    for a in (a0, a1):
        x, y = c + r * math.cos(math.radians(a)), c + r * math.sin(math.radians(a))
        d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=ring)
    h = 0.34 * S * scale
    ox = c + h * 0.08
    pts = [(ox - h * 0.43, c - h / 2), (ox - h * 0.43, c + h / 2), (ox + h * 0.52, c)]
    rounded_triangle(d, pts, h * 0.09, play)
    return im.resize((size, size), Image.LANCZOS)


def main(out):
    os.makedirs(out, exist_ok=True)
    # Full bleed launcher icon (legacy Android, iOS, stores): black square.
    glyph(1024, 1.0, ACCENT, FG, bg=INK).convert('RGB').save(f'{out}/icon.png', optimize=True)
    # Adaptive foreground: glyph inside the 66 percent safe zone on transparent.
    glyph(1024, 0.78, ACCENT, FG).save(f'{out}/android-icon-foreground.png', optimize=True)
    # Adaptive background: solid ink.
    Image.new('RGB', (1024, 1024), INK[:3]).save(f'{out}/android-icon-background.png', optimize=True)
    # Themed (monochrome) icon: single colour shape, the system tints it.
    glyph(1024, 0.78, WHITE, WHITE, track=None).save(f'{out}/android-icon-monochrome.png', optimize=True)
    # Splash: glyph on transparent, splash background is black.
    glyph(1024, 0.9, ACCENT, FG).save(f'{out}/splash-icon.png', optimize=True)
    glyph(48, 1.0, ACCENT, FG, bg=INK).convert('RGB').save(f'{out}/favicon.png', optimize=True)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'assets')
