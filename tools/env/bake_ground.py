# Bake iso 2:1 ground for the village map into 1024px JPG chunks (same pixel space as buildIsoFloor).
import json, math, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, binary_dilation

ROOT = '/workspace/legend-game-map'
L = json.load(open(f'{ROOT}/out/layout.json'))
META = json.load(open(f'{ROOT}/sprites_raw/meta.json'))
W, H = L['w'], L['h']; S = 4
gsub = np.load(f'{ROOT}/out/gtype_sub.npy')
blocked = np.array(L['blocked'], bool)
OUTD = f'{ROOT}/out/ground'; os.makedirs(OUTD, exist_ok=True)
TEX = '/workspace/legend-env/v2/textures'
NT = 9
GRASS, ROAD, YARD, STONE, MUD, WATER, FOREST, CURSED, FIELD = range(9)
LIGHT = np.array([-0.447 * 0.707, 0.894 * 0.707, 0.707])  # toward light, game xy (y down) + z

def load_tex(name, meters, px_per_m=72):
    n = int(meters * px_per_m)
    b = np.asarray(Image.open(f'{TEX}/{name}/basecolor.jpg').convert('RGB').resize((n, n), Image.LANCZOS), np.float32) / 255
    ao = np.asarray(Image.open(f'{TEX}/{name}/ao.jpg').convert('L').resize((n, n), Image.LANCZOS), np.float32) / 255
    nm = np.asarray(Image.open(f'{TEX}/{name}/normal.jpg').convert('RGB').resize((n, n), Image.LANCZOS), np.float32) / 255 * 2 - 1
    nm[..., 1] *= -1  # OpenGL green-up -> image y-down
    nm /= np.linalg.norm(nm, axis=2, keepdims=True) + 1e-6
    shade = np.clip(nm @ LIGHT, 0, 1)
    col = b * (0.35 + 0.65 * ao[..., None]) * (0.55 + 0.75 * shade[..., None])
    return col, meters
T = {
    GRASS: load_tex('ground_dry_grass', 3.0),
    ROAD: load_tex('ground_dirt_road', 3.0),
    YARD: load_tex('ground_courtyard', 3.0),
    STONE: load_tex('ground_flagstone', 3.0),
    MUD: load_tex('ground_mud', 3.0),
}
tint = lambda c, k: (c[0] * np.array(k, np.float32), c[1])
T[FOREST] = tint(load_tex('ground_dry_grass', 2.4), (0.55, 0.62, 0.45))
T[CURSED] = tint(load_tex('ground_mud', 2.6), (0.72, 0.58, 0.74))
T[FIELD] = load_tex('ground_mud', 3.0)
T[WATER] = T[MUD]

# weight fields (sub-res), soft blend
wts = []
for t in range(NT):
    m = (gsub == t).astype(np.float32)
    wts.append(gaussian_filter(m, 1.1 if t in (ROAD, STONE, WATER) else 1.8))
wts = np.stack(wts)
# large-scale macro variation + shadows at sub-res
rngn = np.random.default_rng(3)
macro = gaussian_filter(rngn.random(gsub.shape).astype(np.float32), 22); macro = (macro - macro.mean()) / (macro.std() + 1e-6)
fine = gaussian_filter(rngn.random(gsub.shape).astype(np.float32), 3); fine = (fine - fine.mean()) / (fine.std() + 1e-6)
water_depth = gaussian_filter((gsub == WATER).astype(np.float32), 4)

shadow = np.zeros(gsub.shape, np.float32)
sdir = np.array([0.447, -0.894])
for key, px, py in L['props']:
    m = META[key]; obj = m['obj']
    if obj.startswith('veg_grass') or obj in ('prop_crows', 'prop_bones_skulls', 'prop_bridge_stone', 'prop_bridge_wood'): continue
    b = m['bbox_game']; hgt = min(m['height'], 9)
    if obj.startswith(('prop_tree', 'prop_bamboo', 'veg_bush')):
        # canopy blob offset by height
        rx, ry = (b[2] - b[0]) / 2 * 0.8, (b[3] - b[1]) / 2 * 0.8
        off = hgt * 0.55
        cx, cy = px + sdir[0] * off, py + sdir[1] * off
        x0, x1 = int((cx - rx) * S), int((cx + rx) * S) + 1; y0, y1 = int((cy - ry) * S), int((cy + ry) * S) + 1
        ya, yb, xa, xb = max(0, y0), min(H * S, y1), max(0, x0), min(W * S, x1)
        if yb <= ya or xb <= xa: continue
        yy, xx = np.mgrid[ya:yb, xa:xb]
        d = ((xx / S - cx) / max(rx, .3)) ** 2 + ((yy / S - cy) / max(ry, .3)) ** 2
        shadow[yy, xx] = np.maximum(shadow[yy, xx], np.clip(1.2 - d, 0, 1) * 0.75)
        continue
    # solid: sweep footprint bbox along light dir
    steps = int(min(hgt, 7) * 0.8 * S) + 1
    for k in range(steps):
        o = k / S
        x0 = int((px + b[0] * 0.92 + sdir[0] * o) * S); x1 = int((px + b[2] * 0.92 + sdir[0] * o) * S)
        y0 = int((py + b[1] * 0.92 + sdir[1] * o) * S); y1 = int((py + b[3] * 0.92 + sdir[1] * o) * S)
        x0, y0 = max(0, x0), max(0, y0); x1, y1 = min(W * S, x1), min(H * S, y1)
        if x1 > x0 and y1 > y0:
            shadow[y0:y1, x0:x1] = np.maximum(shadow[y0:y1, x0:x1], 0.85 - 0.35 * k / steps)
shadow = gaussian_filter(shadow, 2.2)
# ambient occlusion near blocked border forest
bl_sub = np.kron(blocked & (np.array(L['ground']) != WATER), np.ones((S, S))).astype(np.float32)
aoc = gaussian_filter(bl_sub, 5)

ISO_W, ISO_H = 64, 32
CW, CHh = (W + H) * ISO_W // 2, (W + H) * ISO_H // 2 + 4
OX, OY = H * ISO_W // 2, 2
CH = 1024
chunks = []
for cy in range(math.ceil(CHh / CH)):
    for cx in range(math.ceil(CW / CH)):
        py, px = np.mgrid[cy * CH:(cy + 1) * CH, cx * CH:(cx + 1) * CH].astype(np.float32)
        ix = px - OX; iy = py - OY
        wx = ix / ISO_W + iy / ISO_H; wy = iy / ISO_H - ix / ISO_W
        inside = (wx >= -0.5) & (wy >= -0.5) & (wx < W + 0.5) & (wy < H + 0.5)
        if not inside.any(): continue
        sc = np.stack([np.clip(wy * S - 0.5, 0, H * S - 1), np.clip(wx * S - 0.5, 0, W * S - 1)])
        samp = lambda f: map_coordinates(f, sc.reshape(2, -1), order=1, mode='nearest').reshape(CH, CH)
        col = np.zeros((CH, CH, 3), np.float32); tot = np.zeros((CH, CH), np.float32)
        for t in range(NT):
            wt = samp(wts[t])
            if wt.max() < 1e-3: continue
            tex, m = T[t]; n = tex.shape[0]
            u = (wx / m * n).astype(np.int64) % n; v = (wy / m * n).astype(np.int64) % n
            c = tex[v, u]
            if t == FIELD:
                fur = 0.78 + 0.22 * np.sin(wx * math.pi * 1.6)
                c = c * fur[..., None] * np.array([1.0, 0.95, 0.85], np.float32)
                rows = (np.sin(wx * math.pi * 1.6) > 0.55)
                c = np.where(rows[..., None], c * np.array([0.85, 1.05, 0.7], np.float32), c)
            if t == WATER:
                dep = samp(water_depth)
                base = np.array([0.05, 0.085, 0.10], np.float32)
                rip = 0.5 + 0.5 * np.sin(wy * 2.3 + np.sin(wx * 1.7) * 1.5)
                c = base[None, None] * (1.1 - 0.5 * dep[..., None]) + (rip * 0.035)[..., None] + 0.08 * c * (1 - dep[..., None])
                hl = (rip > 0.93) * 0.06
                c = c + hl[..., None] * np.array([0.6, 0.7, 0.8], np.float32)
            col += c * wt[..., None]; tot += wt
        col /= np.maximum(tot, 1e-4)[..., None]
        mac = samp(macro); fn = samp(fine)
        col *= (1 + 0.10 * mac + 0.04 * fn)[..., None]
        col *= (1 - 0.5 * samp(shadow))[..., None]
        col *= (1 - 0.45 * np.clip(samp(aoc), 0, 1))[..., None]
        # dusk grade
        col = col * np.array([0.92, 0.86, 0.82], np.float32)
        col = np.clip(col, 0, 1) ** 1.05
        # outside map -> background
        bg = np.array([7, 6, 10], np.float32) / 255
        edge = np.clip(np.minimum.reduce([wx + 0.5, wy + 0.5, W + 0.5 - wx, H + 0.5 - wy]) / 3, 0, 1)
        col = col * edge[..., None] + bg * (1 - edge[..., None])
        img = Image.fromarray((col * 255).astype(np.uint8))
        img.save(f'{OUTD}/ground_{cx}_{cy}.jpg', quality=84, optimize=True)
        chunks.append(f'{cx}_{cy}')
        print('chunk', cx, cy, flush=True)
json.dump(dict(chunk=CH, ox=OX, oy=OY, chunks=chunks), open(f'{ROOT}/out/ground_meta.json', 'w'))
print('chunks', len(chunks))
