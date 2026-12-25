"""Packs CC0 source materials into the few images the game ships.
Usage: python3 -I scripts/pack-textures.py <folder holding ambientCG downloads, one folder per material>
Needs Pillow and NumPy. Sources are listed in ASSET_MANIFEST.md."""
import glob, math, random, sys
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT, S = sys.argv[1], 'src/assets', 512
def find(name, kind):
    f = glob.glob(f'{SRC}/{name}/*{kind}*')
    return Image.open(f[0]) if f else None
def square(im):
    # Oblong tiles repeat the short way until square.
    w, h = im.size
    if w == h: return im.resize((S, S), Image.LANCZOS)
    n = max(w, h); out = Image.new(im.mode, (n, n))
    for y in range(0, n, h):
        for x in range(0, n, w): out.paste(im, (x, y))
    return out.resize((S, S), Image.LANCZOS)
lin = lambda a: np.power(a / 255.0, 2.2)

def detail(rgb, soft=1.0):
    """Colour as a multiple of its own average, so the game's own colours still decide the hue."""
    l = lin(rgb); m = l.reshape(-1, 3).mean(0); d = l / m
    # Most of the variation as light and dark, some as hue.
    g = d.mean(2, keepdims=True); d = g + (d - g) * 0.7
    # Flatten slow drifts that would show as repeats.
    im = Image.fromarray(np.uint8(np.clip(g[..., 0] * 64, 0, 255))); big = Image.new('L', (S * 3, S * 3))
    for y in range(3):
        for x in range(3): big.paste(im, (x * S, y * S))
    low = np.asarray(big.filter(ImageFilter.GaussianBlur(60)))[S:2 * S, S:2 * S] / 64.0
    d = d / np.maximum(0.3, low)[..., None]
    d = np.power(np.clip(d, 0.02, 4), soft)
    return np.uint8(np.clip(np.sqrt(d / 4) * 255, 0, 255))
def from_height(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.dstack([-dx, dy, np.ones_like(h)]); return n / np.linalg.norm(n, axis=2, keepdims=True)
def pack(n, rough): return np.uint8(np.clip(np.dstack([n[..., 0] * 127.5 + 127.5, n[..., 1] * 127.5 + 127.5, rough]), 0, 255))

def material(name, soft=1.0):
    c = np.asarray(square(find(name, 'Color').convert('RGB'))).astype(float); nm = np.asarray(square(find(name, 'NormalGL').convert('RGB'))).astype(float) / 127.5 - 1
    r = find(name, 'Roughness'); r = np.asarray(square(r.convert('L'))).astype(float) if r else np.full((S, S), 210.0)
    return detail(c, soft), pack(nm, r)
def siding():
    """Painted overlapping boards, eight to the tile. Made here."""
    y = np.linspace(0, 8, S, endpoint=False); f = y % 1; prof = np.where(f > 0.94, (1 - f) / 0.06, f / 0.94)
    rng = np.random.default_rng(3); grain = np.asarray(Image.fromarray(np.uint8(rng.random((S, 32)) * 255)).resize((S, S), Image.BICUBIC)).astype(float) / 255
    n = from_height(np.repeat(prof[:, None], S, 1) * 14 + grain * 1.1, 0.25)
    shade = np.where(f > 0.93, 0.35, 0.93 + f * 0.1)[:, None] * (0.95 + grain * 0.1)
    return np.uint8(np.clip(np.sqrt(np.repeat(shade[..., None], 3, 2) / 4) * 255, 0, 255)), pack(n, np.full((S, S), 150.0))

LAYERS = [('Grass004', .85), ('Ground054', 1), ('Rock051', .8), ('Ground103', .9), ('Asphalt031', .8), ('Bricks108A', .7), ('PavingStones070', .8), ('RoofingTiles014A', .9), ('WoodFloor051', 1), (None, 1), ('Plaster001', 1), ('Bricks105', .9), ('Bark014', .7), ('Fabric030', 1)]
A, B = Image.new('RGB', (S, S * len(LAYERS))), Image.new('RGB', (S, S * len(LAYERS)))
for i, (name, soft) in enumerate(LAYERS):
    a, b = material(name, soft) if name else siding()
    A.paste(Image.fromarray(a), (0, i * S)); B.paste(Image.fromarray(b), (0, i * S))
A.save(f'{OUT}/skins-color.webp', quality=74, method=6)
B.save(f'{OUT}/skins-shape.jpg', quality=72, subsampling=0, optimize=True)

# Open water, as a tiling pattern of many small waves. Made here.
rng = np.random.default_rng(8); W = 256; yy, xx = np.mgrid[0:W, 0:W] * 2 * math.pi / W; h = np.zeros((W, W))
for _ in range(90):
    a, k = rng.normal(0.6, 0.8), rng.uniform(2, 22); kx, ky = round(math.cos(a) * k), round(math.sin(a) * k)
    if kx or ky: h += np.sin(kx * xx + ky * yy + rng.uniform(0, 6.28)) / (math.hypot(kx, ky) ** 1.15)
Image.fromarray(np.uint8(pack(from_height(h, 2.2), (h - h.min()) / np.ptp(h) * 255))).save(f'{OUT}/waves.jpg', quality=84, subsampling=0)

# ---- leaves: a sheet of clumps, 3 across and 3 down ----
random.seed(5); C = 512
def cut(name, kind='Color'):
    """Every separate leaf in a scan, cropped, with its outline as transparency."""
    from collections import deque
    im, op = find(name, 'Color').convert('RGB'), find(name, 'Opacity').convert('L'); im = im.resize(op.size)
    small = np.asarray(op.resize((256, 256))) > 90; seen = np.zeros_like(small); out = []
    for sy in range(256):
        for sx in range(256):
            if not small[sy, sx] or seen[sy, sx]: continue
            q, box = deque([(sy, sx)]), [sx, sy, sx, sy]; seen[sy, sx] = True; n = 0
            while q:
                y, x = q.popleft(); n += 1; box = [min(box[0], x), min(box[1], y), max(box[2], x), max(box[3], y)]
                for b, a in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                    if 0 <= a < 256 and 0 <= b < 256 and small[b, a] and not seen[b, a]: seen[b, a] = True; q.append((b, a))
            if n > 60:
                f = op.size[0] / 256; b = (int(box[0] * f - 4), int(box[1] * f - 4), int(box[2] * f + 8), int(box[3] * f + 8)); l = im.crop(b).convert('RGBA'); l.putalpha(op.crop(b)); out.append(l)
    return out
def tint(l, mul, grey=0.0):
    a = np.asarray(l).astype(float); g = a[..., :3].mean(2, keepdims=True); a[..., :3] = np.clip((a[..., :3] * (1 - grey) + g * grey) * np.array(mul), 0, 255); return Image.fromarray(np.uint8(a), 'RGBA')
def place(cell, leaf, x, y, size, angle, light):
    k = size / max(leaf.size); l = leaf.resize((max(1, int(leaf.width * k)), max(1, int(leaf.height * k))), Image.LANCZOS).rotate(angle, expand=True, resample=Image.BICUBIC); l = tint(l, (light, light, light)); cell.alpha_composite(l, (int(np.clip(x - l.width / 2, 0, C - l.width)), int(np.clip(y - l.height / 2, 0, C - l.height))))
def clump(leaves, n, size, mul, grey=0.0, petals=False):
    cell = Image.new('RGBA', (C, C)); ls = [tint(l, mul, grey) for l in leaves]
    for i in range(n):
        t = i / n; r = 0.44 * C * math.sqrt(random.random()) * (1 - t * 0.35); a = random.uniform(0, 6.283)
        place(cell, random.choice(ls), C / 2 + math.cos(a) * r, C / 2 + math.sin(a) * r, size * random.uniform(0.75, 1.2), random.uniform(0, 360), 0.7 + 0.42 * t)
    return cell
def blossom():
    cell = Image.new('RGBA', (C, C)); yy, xx = np.mgrid[0:64, 0:64] / 31.5 - 1; r, a = np.hypot(xx, yy), np.arctan2(yy, xx)
    edge = 0.62 + 0.34 * np.abs(np.cos(a * 2.5)); mask = np.clip((edge - r) * 14, 0, 1); f = np.dstack([np.full_like(r, 255), 176 + 60 * r, 196 + 45 * r, mask * 255]); f[r < 0.16, :3] = (250, 205, 90); f = Image.fromarray(np.uint8(np.clip(f, 0, 255)), 'RGBA')
    for i in range(430):
        t = i / 430; rr = 0.45 * C * math.sqrt(random.random()) * (1 - t * 0.3); an = random.uniform(0, 6.283); place(cell, f, C / 2 + math.cos(an) * rr, C / 2 + math.sin(an) * rr, 44 * random.uniform(0.7, 1.2), random.uniform(0, 360), 0.8 + 0.25 * t)
    return cell
def frond(leaves):
    """A palm leaf from grass blades set along a stem, tip at the right."""
    cell = Image.new('RGBA', (C, C)); ls = [tint(l, (0.95, 1.05, 0.7)) for l in leaves]
    for i in range(46):
        t = i / 46; x = 20 + t * (C - 60); ln = 200 * math.sin(math.pi * min(1, 0.16 + t * 0.84)) + 40
        for s in (-1, 1):
            l = random.choice(ls); an = s * (62 - 40 * t); k = ln / l.height; b = l.resize((max(8, int(l.width * k * 1.1)), int(ln)), Image.LANCZOS).rotate(-90 + an, expand=True, resample=Image.BICUBIC); b = tint(b, (0.75 + 0.35 * random.random(),) * 3)
            bx, by = x + math.cos(math.radians(an)) * ln / 2, C / 2 - math.sin(math.radians(an)) * ln / 2; cell.alpha_composite(b, (int(np.clip(bx - b.width / 2, 0, C - b.width)), int(np.clip(by - b.height / 2, 0, C - b.height))))
    from PIL import ImageDraw
    ImageDraw.Draw(cell).line([(8, C // 2), (C - 50, C // 2)], fill=(150, 160, 80, 255), width=9); return cell
def green(l):
    a = np.asarray(l).astype(float); a[..., 0] = np.minimum(a[..., 0], a[..., 1] * 0.84); return Image.fromarray(np.uint8(a), 'RGBA')
def tuft(leaves, seeds):
    cell = Image.new('RGBA', (C, C)); ls = [green(tint(l, (1.05, 1.1, 0.8))) for l in leaves]
    for i in range(74):
        l = random.choice(ls if i % 9 else seeds); ln = C * random.uniform(0.45, 0.96); k = ln / l.height; x = C / 2 + random.gauss(0, 1) * 92; lean = (x - C / 2) * -0.11 + random.uniform(-9, 9)
        b = l.resize((max(9, int(l.width * k * (0.95 if i % 9 else 1))), int(ln)), Image.LANCZOS).rotate(lean, expand=True, resample=Image.BICUBIC); b = tint(b, (0.62 + 0.5 * i / 74,) * 3)
        cell.alpha_composite(b, (int(np.clip(x - b.width / 2 - math.sin(math.radians(lean)) * ln / 2, 0, C - b.width)), max(0, C - b.height + 4)))
    # Darker towards the roots.
    a = np.asarray(cell).astype(float); a[..., :3] *= np.linspace(1.12, 0.62, C)[:, None, None]; return Image.fromarray(np.uint8(np.clip(a, 0, 255)), 'RGBA')
bark = Image.fromarray(np.uint8(np.clip(np.asarray(find('Bark014', 'Color').convert('RGB').resize((C, C))).astype(float) * 1.05, 0, 255))).convert('RGBA')
blades = [l.rotate(0) for l in cut('Foliage001')]
cells = [clump(cut('LeafSet016'), 230, 84, (0.62, 0.74, 0.5)), clump(cut('LeafSet024'), 270, 68, (0.98, 1.0, 0.7)), blossom(),
         clump(cut('LeafSet019'), 95, 165, (1.35, 1.45, 1.35)), frond(blades), clump(cut('LeafSet022'), 240, 74, (0.72, 0.9, 0.62)),
         tuft(blades, cut('Foliage003')), bark, clump(cut('LeafSet023'), 190, 76, (0.6, 0.72, 0.6))]
sheet = Image.new('RGBA', (C * 3, C * 3))
for i, c in enumerate(cells): sheet.paste(c, ((i % 3) * C, (i // 3) * C))
# Spread leaf colour into the clear parts so edges do not pick up a dark fringe.
a = np.asarray(sheet).astype(float); al = a[..., 3:] / 255; rgb = a[..., :3] * al
for cy in range(3):
    for cx in range(3):
        s = (slice(cy * C, cy * C + C), slice(cx * C, cx * C + C)); m = rgb[s].sum((0, 1)) / max(1, al[s].sum()); fill = a[s]; fill[..., :3] = np.where(al[s] > 0.35, fill[..., :3], m * 0.9)
Image.fromarray(np.uint8(a), 'RGBA').resize((1152, 1152), Image.LANCZOS).save(f'{OUT}/leaves.webp', quality=78, method=6, alpha_quality=60, exact=True)
sheet.convert('RGBA').save(f'{SRC}/../leaves-check.png')
