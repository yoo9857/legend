# 서관진 (village + outskirts) layout generator.
# Game grid: x -> (screen right-down), y -> (screen left-down); 1 tile = 1 m.
# Outputs: out/layout.json (tiles, ground, props, rooms, zones), out/map_topdown.png
import json, math, random, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = '/workspace/legend-game-map'
META = json.load(open(f'{ROOT}/sprites_raw/meta.json'))
OUT = f'{ROOT}/out'; os.makedirs(OUT, exist_ok=True)
W, H = 192, 160
S = 4  # sub-samples per tile for ground painting
rng = random.Random(20261207)
nrng = np.random.default_rng(7)

# ground types
GRASS, ROAD, YARD, STONE, MUD, WATER, FOREST, CURSED, FIELD = range(9)
GNAMES = ['grass', 'road', 'yard', 'stone', 'mud', 'water', 'forest', 'cursed', 'field']

# ---------- smooth value noise ----------
def vnoise(scale, seed):
    r = np.random.default_rng(seed)
    gw, gh = int(W * S / scale) + 3, int(H * S / scale) + 3
    g = r.random((gh, gw)).astype(np.float32)
    ys, xs = np.mgrid[0:H * S, 0:W * S].astype(np.float32) / scale
    x0 = xs.astype(int); y0 = ys.astype(int); fx = xs - x0; fy = ys - y0
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
    a = g[y0, x0]; b = g[y0, x0 + 1]; c = g[y0 + 1, x0]; d = g[y0 + 1, x0 + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
N1 = vnoise(24, 1) * 0.65 + vnoise(7, 2) * 0.35  # edge wobble
SY, SX = np.mgrid[0:H * S, 0:W * S].astype(np.float32)
SXw = (SX + 0.5) / S; SYw = (SY + 0.5) / S  # world coords of sub-samples

gtype = np.full((H * S, W * S), GRASS, np.uint8)

def seg_dist(px, py, pts):
    d = np.full(px.shape, 1e9, np.float32)
    for (ax, ay), (bx, by) in zip(pts[:-1], pts[1:]):
        vx, vy = bx - ax, by - ay; L2 = vx * vx + vy * vy or 1e-6
        t = np.clip(((px - ax) * vx + (py - ay) * vy) / L2, 0, 1)
        d = np.minimum(d, np.hypot(px - (ax + t * vx), py - (ay + t * vy)))
    return d

def smooth_pts(pts, n=6):
    # Catmull-Rom subdivision for organic curves
    out = []
    P = [pts[0]] + pts + [pts[-1]]
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = map(np.array, (P[i - 1], P[i], P[i + 1], P[i + 2]))
        for k in range(n):
            t = k / n
            out.append(tuple(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)))
    out.append(tuple(pts[-1]))
    return out

def paint_mask(mask, t):
    gtype[mask] = t

def poly_mask(pts, hw, wob=0.8):
    pts = smooth_pts(pts)
    return seg_dist(SXw, SYw, pts) < hw + (N1 - 0.5) * 2 * wob

def rect_mask(x0, y0, x1, y1, wob=0.7):
    dx = np.maximum(np.maximum(x0 - SXw, SXw - x1), 0); dy = np.maximum(np.maximum(y0 - SYw, SYw - y1), 0)
    return np.hypot(dx, dy) < (N1 - 0.35) * 2 * wob

def circ_mask(cx, cy, r, wob=0.8):
    return np.hypot(SXw - cx, SYw - cy) < r + (N1 - 0.5) * 2 * wob

# ---------------- zones (for HUD + scatter rules) ----------------
ZONES = [
    ('gate', '서관진 어귀', 0, 60, 30, 110),
    ('plaza', '우물 광장', 56, 66, 86, 94),
    ('compound', '양반댁', 34, 24, 82, 56),
    ('shrine', '성황당', 86, 26, 114, 60),
    ('market', '장터', 48, 90, 96, 116),
    ('village', '서관진 마을', 24, 56, 114, 118),
    ('farm', '논밭', 22, 116, 100, 156),
    ('mill', '물레방아', 100, 124, 116, 150),
    ('graveyard', '공동묘지', 130, 8, 186, 54),
    ('ruin', '창성 폐허', 146, 64, 188, 134),
    ('deadwood', '고사목 숲', 120, 134, 188, 156),
    ('forest', '숲 가장자리', 118, 4, 188, 156),
    ('outer', '서관진 외곽', 0, 0, W, H),
]

# ---------------- roads / stream ----------------
MAIN = [(0, 84), (14, 84), (26, 84), (42, 83), (58, 82), (70, 80), (84, 80), (98, 82), (110, 84), (118, 84), (126, 84), (140, 86), (152, 90), (164, 95), (175, 99)]
NORTH = [(68, 74), (62, 64), (59, 54), (58, 44)]
SHRINE_P = [(76, 74), (86, 66), (96, 58), (100, 50)]
SOUTH = [(70, 88), (70, 100), (70, 112), (70, 124), (71, 140), (72, 152)]
FARM_W = [(70, 134), (56, 134), (40, 134), (26, 134)]
MILL_P = [(71, 128), (86, 130), (100, 134), (110, 138), (120, 140), (130, 142), (146, 144), (166, 146)]
GRAVE_P = [(128, 84), (130, 70), (134, 56), (142, 44), (150, 34), (160, 30)]
JEONG_P = [(98, 82), (104, 74), (106, 70)]
STREAM = [(122, 0), (120, 14), (116, 30), (118, 46), (115, 62), (117, 76), (118, 92), (114, 108), (116, 124), (118, 140), (115, 160)]
STREAM_S = smooth_pts(STREAM, 8)

def stream_x(y):
    best = None
    for (ax, ay), (bx, by) in zip(STREAM_S[:-1], STREAM_S[1:]):
        if min(ay, by) <= y <= max(ay, by) and ay != by:
            return ax + (y - ay) / (by - ay) * (bx - ax)
    return STREAM_S[-1][0]

# base areas
paint_mask(rect_mask(118, 4, 192, 160, 3.0), FOREST)
paint_mask(rect_mask(0, 0, 192, 7, 2.0) | rect_mask(0, 153, 192, 160, 2.0) | rect_mask(0, 0, 8, 160, 2.0) | rect_mask(185, 0, 192, 160, 2.0), FOREST)
paint_mask(rect_mask(130, 10, 184, 52, 2.5), GRASS)  # graveyard clearing
paint_mask(rect_mask(148, 66, 186, 132, 3.0), CURSED)
paint_mask(rect_mask(124, 136, 186, 154, 2.0) & (N1 > 0.45), MUD)
# farmland plots
PLOTS = [(28, 118, 46, 131), (50, 118, 66, 131), (28, 137, 46, 151), (50, 137, 66, 151), (75, 117, 94, 127), (76, 143, 94, 152)]
for (a, b, c, d) in PLOTS: paint_mask(rect_mask(a, b, c, d, 0.35), FIELD)
# yards / squares
paint_mask(rect_mask(36, 26, 80, 52, 0.5), YARD)  # compound
paint_mask(rect_mask(50, 92, 92, 114, 1.2), YARD)  # market
paint_mask(rect_mask(88, 30, 112, 58, 1.0), YARD)  # shrine
paint_mask(circ_mask(70, 80, 9.5, 0.6), STONE)  # plaza
paint_mask(rect_mask(92, 38, 108, 52, 0.4), STONE)  # shrine court
paint_mask(circ_mask(106, 70, 4.5, 0.4), STONE)  # jeongja
paint_mask(circ_mask(176, 99, 7.5, 1.0), STONE)  # ruin core (old altar)
# roads
for pts, hw in [(MAIN, 2.6), (NORTH, 1.8), (SHRINE_P, 1.5), (SOUTH, 2.0), (FARM_W, 1.4), (MILL_P, 1.5), (GRAVE_P, 1.5), (JEONG_P, 1.2)]:
    paint_mask(poly_mask(pts, hw, 0.6), ROAD)
# stream + banks
sd = seg_dist(SXw, SYw, STREAM_S) + (N1 - 0.5) * 1.4
gtype[(sd < 3.8) & (gtype != ROAD)] = MUD
gtype[sd < 2.3] = WATER
# mill race pond
paint_mask(circ_mask(113, 131, 2.2, 0.4), WATER)

# tile-level ground: majority of sub-samples
gt = gtype.reshape(H, S, W, S).transpose(0, 2, 1, 3).reshape(H, W, S * S)
ground = np.zeros((H, W), np.uint8)
for y in range(H):
    for x in range(W):
        ground[y, x] = np.bincount(gt[y, x], minlength=9).argmax()

blocked = np.zeros((H, W), bool)
blocked[ground == WATER] = True
# border band (forest wall)
yy, xx = np.mgrid[0:H, 0:W]
edge = np.minimum.reduce([xx, yy, W - 1 - xx, H - 1 - yy]).astype(np.float32)
bn = N1[::S, ::S][:H, :W]
blocked |= edge < 4 + (bn * 3).astype(int)

reserved = np.zeros((H, W), np.uint8)  # 1 = road/clearing keep-free, 2 = prop
roadtiles = ground == ROAD
reserved[roadtiles] = 1
reserved[ground == STONE] = 1

props = []

NONBLOCK = {'veg_grass_clump', 'prop_crows', 'prop_bones_skulls', 'prop_bridge_stone', 'prop_bridge_wood', 'veg_bush', 'prop_rock_b'}
GROUND_LAYER = {'prop_bones_skulls', 'prop_bridge_stone', 'prop_bridge_wood'}

def occ_tiles(key, x, y):
    m = META[key]; o = m['occ']
    if not o: return []
    res = o['res']; g = np.array([[c == '1' for c in r] for r in o['rows']], bool)
    cnt = {}
    ys, xs = np.nonzero(g)
    gx = x + o['x0'] + (xs + 0.5) * res; gy = y + o['y0'] + (ys + 0.5) * res
    for tx, ty in zip(np.floor(gx).astype(int), np.floor(gy).astype(int)):
        cnt[(tx, ty)] = cnt.get((tx, ty), 0) + 1
    thr = 3 if res == 0.25 else 1
    return [k for k, v in cnt.items() if v >= thr]

def bbox_tiles(key, x, y, pad=0.0):
    b = META[key]['bbox_game']
    return (int(math.floor(x + b[0] - pad)), int(math.floor(y + b[1] - pad)), int(math.ceil(x + b[2] + pad)), int(math.ceil(y + b[3] + pad)))

def place(obj, x, y, rot=0, force=False, avoid_road=True, pad=0.3):
    key = f'{obj}_r{rot}'
    if key not in META:
        key = f'{obj}_r0'
        if key not in META: return False
    tiles = occ_tiles(key, x, y) if obj not in NONBLOCK else []
    x0, y0, x1, y1 = bbox_tiles(key, x, y, 0)
    if not force:
        if x0 < 1 or y0 < 1 or x1 > W - 1 or y1 > H - 1:
            # allow trees to spill out at the border
            if not obj.startswith(('prop_tree', 'prop_bamboo', 'veg_')): return False
        foot = tiles if tiles else [(int(x), int(y))]
        for tx, ty in foot:
            if not (0 <= tx < W and 0 <= ty < H): continue
            if reserved[ty, tx] == 2: return False
            if avoid_road and reserved[ty, tx] == 1: return False
            if ground[ty, tx] == WATER and not obj.startswith('prop_bridge'): return False
    for tx, ty in tiles:
        if 0 <= tx < W and 0 <= ty < H:
            blocked[ty, tx] = True; reserved[ty, tx] = 2
    if not tiles and obj not in ('veg_grass_clump', 'prop_crows', 'prop_bones_skulls') and 0 <= int(y) < H and 0 <= int(x) < W:
        reserved[int(y), int(x)] = 2
    props.append([key, round(x, 2), round(y, 2)])
    return True

# ---------------- bridges (walkable deck over water) ----------------
def bridge(obj, y):
    x = stream_x(y)
    props.append([f'{obj}_r0', round(x, 2), round(y + 0.5, 2)])
    hl = META[f'{obj}_r0']['bbox_game'][2]
    for tx in range(int(x - hl), int(x + hl) + 1):
        for ty in (int(y) - 1, int(y), int(y) + 1):
            blocked[ty, tx] = False; reserved[ty, tx] = 1
            ground[ty, tx] = ROAD if ground[ty, tx] == WATER else ground[ty, tx]
        for ty in (int(y) - 2, int(y) + 2):
            if ground[ty, tx] == WATER: blocked[ty, tx] = True
bridge('prop_bridge_stone', 84)
bridge('prop_bridge_wood', 140)

# ---------------- gate & palisade ----------------
place('bld_gate_village', 24.5, 84.5, 90, force=True)
for ty in list(range(44, 78, 3)) + list(range(92, 128, 3)):
    place('prop_palisade_section', 24.5, ty + 0.5, 90, force=True)
place('bld_watchtower', 30, 73, 0); place('bld_watchtower', 30, 96, 0)
place('prop_jangseung_pair', 18.5, 79.5, 90); place('prop_jangseung_pair', 18.5, 89.5, 90)
place('prop_signpost', 12.5, 80.5, 0); place('prop_talisman_post', 21, 78); place('prop_talisman_post', 21, 91)
place('prop_lantern_pole', 28, 80); place('prop_lantern_pole', 28, 89)

# ---------------- plaza ----------------
place('prop_well', 70.5, 80.5, 0, force=True)
for a in range(0, 360, 60):
    r = 8.2; place('prop_lantern_pole', 70.5 + r * math.cos(math.radians(a + 15)), 80.5 + r * math.sin(math.radians(a + 15)), 0, avoid_road=False)
place('prop_signpost', 79, 86, 90, avoid_road=False); place('prop_talisman_post', 62, 74, avoid_road=False)
place('prop_hand_cart', 63, 87, 0, avoid_road=False); place('prop_barrels_sacks', 78, 74, 0, avoid_road=False)

# ---------------- compound (양반댁) ----------------
place('bld_compound_gate', 58.5, 54, 0, force=True)
for x in [37.5, 40.5, 43.5, 46.5]:  place('prop_wall_stone', x + 0.5, 54.5, 0)
for x in [70.5, 73.5, 76.5, 79.5]: place('prop_wall_stone', x + 0.5, 54.5, 0)
for y in range(27, 54, 3): place('prop_wall_stone', 35.5, y + 0.5, 90); place('prop_wall_stone', 81.5, y + 0.5, 90)
for x in range(37, 81, 3): place('prop_wall_stone', x + 0.5, 25.5, 0)
place('bld_house_giwa', 50, 38, 0); place('bld_house_giwa_L', 70, 36, 0)
place('prop_onggi_row', 42, 48, 90); place('prop_onggi_row', 45, 48, 90); place('prop_onggi_row', 77, 47, 0)
place('prop_woodpile', 77, 50, 0); place('prop_tree_pine', 40, 30, 90); place('prop_lantern_pole', 55, 49); place('prop_lantern_pole', 62, 49)
place('prop_stone_pagoda', 62.5, 45.5, 0)

# ---------------- shrine (성황당) ----------------
place('bld_shrine_seonghwangdang', 100.5, 43.5, 0, force=True)
place('prop_stone_pagoda', 92, 54); place('prop_jangseung_pair', 88, 63, 0, avoid_road=False)
for p in [(90, 34), (110, 34), (90, 52), (110, 52), (96, 56), (105, 56)]: place('prop_talisman_post', *p)
place('prop_barrier_ropes', 100.5, 56.5, 0); place('prop_lantern_pole', 94, 57); place('prop_lantern_pole', 107, 57)
place('prop_rock_c', 111, 40); place('prop_rock_c', 89, 44); place('prop_bamboo_grove', 112, 30, 0); place('prop_bamboo_grove', 88, 30, 0)

# ---------------- jeongja (stream-side pavilion) ----------------
place('bld_jeongja', 106.5, 69.5, 0, force=True)
place('prop_rock_a', 111, 64, 90); place('prop_tree_pine', 101, 64, 180); place('veg_bush', 110, 75)

# ---------------- market (장터) ----------------
for y in (95, 101, 107):
    place('prop_market_stall', 65.5, y + 0.5, 90, avoid_road=False); place('prop_market_stall', 75.5, y + 0.5, 90, avoid_road=False)
place('bld_tavern_jumak', 56, 104, 90); place('bld_forge', 86, 97, 270); place('bld_stable_ox', 86, 108.5, 270)
place('prop_barrels_sacks', 62, 112, 0); place('prop_barrels_sacks', 79, 92, 90); place('prop_hand_cart', 80, 112, 0)
place('prop_onggi_row', 52, 96, 0); place('prop_woodpile', 91, 103, 90); place('prop_lantern_pole', 67, 92); place('prop_lantern_pole', 74, 114)
place('prop_lantern_pole', 61, 98); place('prop_bonfire', 81, 103)

# ---------------- houses ----------------
HOUSES = [(36, 74, 0), (48, 73, 0), (34, 95, 180), (47, 96, 180), (39, 62, 0), (90, 90, 180), (102, 92, 180), (98, 102, 180),
          (92, 70, 0), (82, 60, 90), (30, 106, 90), (42, 108, 0), (102, 114, 180), (84, 120, 90)]
for i, (x, y, r) in enumerate(HOUSES):
    obj = 'bld_house_choga' if i % 4 != 3 else 'bld_house_giwa'
    if not place(obj, x, y, r):
        place('bld_house_choga', x, y, (r + 90) % 360)
# yard props around houses
for (x, y, r) in HOUSES:
    for _ in range(3):
        ox, oy = x + rng.uniform(-7, 7), y + rng.uniform(-6, 6)
        place(rng.choice(['prop_onggi_row', 'prop_woodpile', 'prop_straw_bundles', 'prop_hand_cart', 'prop_drying_rack', 'veg_bush']), ox, oy, rng.choice([0, 90]))
# fences along village south side
for x in range(30, 50, 2): place('prop_fence_straight', x + 0.5, 114.5, 0)

# ---------------- farmland ----------------
for (a, b, c, d) in PLOTS:
    for _ in range(4):
        place(rng.choice(['prop_straw_bundles', 'prop_straw_bundles', 'prop_drying_rack']), rng.uniform(a + 2, c - 2), rng.uniform(b + 2, d - 2), rng.choice([0, 90]))
    for x in range(a, c, 2):
        if rng.random() < 0.55: place('prop_fence_straight', x + 1, d + 1.2, 0)
place('bld_house_choga', 86, 138, 0); place('bld_stable_ox', 96, 140, 0); place('prop_woodpile', 80, 141, 0)

# ---------------- mill ----------------
place('bld_mill_waterwheel', 107, 131, 90, force=True)
place('prop_straw_bundles', 104, 140, 0); place('prop_barrels_sacks', 101, 128, 0); place('prop_hand_cart', 98, 136, 90)

# ---------------- graveyard ----------------
for gy in range(16, 50, 7):
    for gx in range(136, 182, 6):
        if rng.random() < 0.7: place('prop_grave_mound', gx + rng.uniform(-1, 1), gy + rng.uniform(-1, 1), rng.choice([0, 90]))
for _ in range(10): place('prop_tree_dead', rng.uniform(132, 184), rng.uniform(12, 52), rng.choice([0, 90]))
for _ in range(8): place('prop_talisman_post', rng.uniform(134, 182), rng.uniform(14, 50))
for _ in range(6): place('prop_crows', rng.uniform(134, 182), rng.uniform(14, 50))
for _ in range(6): place('prop_bones_skulls', rng.uniform(134, 182), rng.uniform(14, 50))
place('prop_stone_pagoda', 158, 33); place('prop_jangseung_pair', 132, 58, 90, avoid_road=False)

# ---------------- haunted ruin (창성 폐허) ----------------
place('prop_tree_cursed', 171, 106, 0)
for p in [(156, 76, 0), (170, 72, 90), (158, 123, 180), (174, 125, 0), (182, 84, 270), (151, 105, 90), (183, 114, 270), (163, 86, 180)]:
    place('bld_house_ruined', *p)
for a in range(0, 360, 40):
    place('prop_talisman_post', 176 + 9.5 * math.cos(math.radians(a)), 99 + 9.5 * math.sin(math.radians(a)), avoid_road=False)
for p in [(166, 98), (180, 92), (160, 112), (150, 90)]: place('prop_bonfire', *p, avoid_road=False)
for _ in range(16): place('prop_bones_skulls', rng.uniform(150, 186), rng.uniform(68, 130), avoid_road=False)
for _ in range(8): place('prop_crows', rng.uniform(150, 186), rng.uniform(68, 130))
for _ in range(14): place('prop_tree_dead', rng.uniform(148, 186), rng.uniform(66, 132), rng.choice([0, 90]))
for _ in range(10): place('prop_palisade_section', rng.uniform(148, 186), rng.choice([67, 131]) + rng.uniform(-1, 1), 0)
for _ in range(6): place('prop_barrier_ropes', rng.uniform(150, 184), rng.uniform(70, 128), rng.choice([0, 90]))
place('prop_stone_pagoda', 182, 103, avoid_road=False)

# ---------------- dead wood SE ----------------
for _ in range(40): place('prop_tree_dead', rng.uniform(122, 188), rng.uniform(134, 156), rng.choice([0, 90]))
for _ in range(16): place('prop_rock_a', rng.uniform(122, 188), rng.uniform(134, 156), rng.choice([0, 90]))
for _ in range(10): place('prop_bones_skulls', rng.uniform(122, 188), rng.uniform(134, 156))

# ---------------- combat rooms (spawn areas) & safe rooms ----------------
ROOMS = [
    dict(name='우물 광장', x=64, y=74, w=13, h=13, safe=True),     # 0 spawn
    dict(name='창성 폐허 제단', x=170, y=93, w=12, h=12),            # 1 exit (guardian)
    dict(name='장터', x=60, y=94, w=20, h=18, safe=True),
    dict(name='양반댁', x=40, y=28, w=38, h=24, safe=True),
    dict(name='성황당', x=88, y=30, w=24, h=28, safe=True),
    dict(name='서관진 어귀', x=6, y=78, w=16, h=12, safe=True),
    dict(name='숲 가장자리 북쪽 공터', x=124, y=56, w=14, h=12),
    dict(name='숲 가장자리 남쪽 공터', x=124, y=104, w=14, h=12),
    dict(name='공동묘지 서쪽', x=134, y=16, w=18, h=16),
    dict(name='공동묘지 동쪽', x=158, y=24, w=20, h=18),
    dict(name='창성 폐허 북쪽', x=152, y=68, w=16, h=12),
    dict(name='창성 폐허 남쪽', x=152, y=116, w=18, h=12),
    dict(name='창성 폐허 서쪽', x=148, y=92, w=12, h=14),
    dict(name='고사목 숲', x=140, y=136, w=20, h=14),
    dict(name='고사목 숲 동쪽', x=164, y=138, w=18, h=12),
    dict(name='논밭 가장자리', x=24, y=138, w=14, h=12),
]
# keep combat rooms + safe rooms clear of forest scatter
for r in ROOMS:
    sub = reserved[r['y']:r['y'] + r['h'], r['x']:r['x'] + r['w']]
    sub[sub == 0] = 1

# ---------------- forest scatter ----------------
def scatter(obj_weights, region, n, min_d):
    x0, y0, x1, y1 = region; pts = []
    tries = 0
    while len(pts) < n and tries < n * 30:
        tries += 1
        x, y = rng.uniform(x0, x1), rng.uniform(y0, y1)
        if any((x - a) ** 2 + (y - b) ** 2 < min_d * min_d for a, b in pts): continue
        obj, rots = rng.choices([o for o, _, _ in obj_weights], [w for _, w, _ in obj_weights])[0], None
        rots = next(r for o, _, r in obj_weights if o == obj)
        if place(obj, x, y, rng.choice(rots)): pts.append((x, y))
    return pts
FOREST_MIX = [('prop_tree_pine', 6, [0, 90, 180]), ('prop_tree_dead', 1, [0, 90]), ('veg_bush', 2, [0, 90]), ('prop_bamboo_grove', 1, [0]), ('prop_rock_a', 1, [0, 90]), ('prop_rock_c', 0.5, [0])]
# east forest (outside graveyard/ruin)
scatter(FOREST_MIX, (122, 54, 150, 134), 110, 3.2)
scatter(FOREST_MIX, (122, 4, 134, 60), 30, 3.2)
scatter(FOREST_MIX, (146, 54, 190, 68), 30, 3.4)
scatter(FOREST_MIX, (184, 4, 192, 160), 30, 3.4)
# border forest ring
BORDER = [('prop_tree_pine', 8, [0, 90, 180]), ('prop_tree_dead', 1, [0, 90]), ('prop_bamboo_grove', 1, [0])]
for region in [(-2, -2, 194, 7), (-2, 152, 194, 162), (-2, -2, 7, 162), (185, -2, 194, 162)]:
    scatter(BORDER, region, 120, 3.6)
# village greenery
scatter([('prop_tree_pine', 3, [0, 90, 180]), ('veg_bush', 3, [0, 90]), ('prop_rock_a', 1, [0, 90]), ('prop_bamboo_grove', 1, [0])], (8, 8, 116, 152), 90, 4.5)
# grass clumps everywhere (non blocking)
for _ in range(900):
    x, y = rng.uniform(4, 188), rng.uniform(4, 156)
    if ground[int(y), int(x)] in (GRASS, FOREST, FIELD, CURSED, MUD) and reserved[int(y), int(x)] != 2:
        props.append([f'veg_grass_clump_r{rng.choice([0, 90])}', round(x, 2), round(y, 2)])

# ---------------- spawn / exit ----------------
spawn = (70.5, 85.5)
exitp = (176.5, 99.5)
for (sx_, sy_) in (spawn, exitp):
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            blocked[int(sy_) + dy, int(sx_) + dx] = False

# connectivity: flood from spawn; any walkable tile unreachable becomes blocked (no hidden pockets)
from collections import deque
seen = np.zeros_like(blocked); q = deque([(int(spawn[1]), int(spawn[0]))]); seen[q[0]] = True
while q:
    y, x = q.popleft()
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        ny, nx = y + dy, x + dx
        if 0 <= ny < H and 0 <= nx < W and not blocked[ny, nx] and not seen[ny, nx]:
            seen[ny, nx] = True; q.append((ny, nx))
pockets = (~blocked) & (~seen)
print('pockets filled', int(pockets.sum()))
blocked |= pockets
assert seen[int(exitp[1]), int(exitp[0])], 'exit unreachable'
for r in ROOMS:
    cx, cy = int(r['x'] + r['w'] / 2), int(r['y'] + r['h'] / 2)
    ok = seen[r['y']:r['y'] + r['h'], r['x']:r['x'] + r['w']].sum()
    print(r['name'], 'walkable', int(ok), 'of', r['w'] * r['h'])

props.sort(key=lambda p: p[1] + p[2])
print('props', len(props), 'blocked', int(blocked.sum()), 'walkable', int((~blocked).sum()))
json.dump(dict(w=W, h=H, ground=ground.tolist(), blocked=blocked.astype(int).tolist(), props=props, rooms=ROOMS,
               zones=[dict(id=z[0], name=z[1], x0=z[2], y0=z[3], x1=z[4], y1=z[5]) for z in ZONES],
               spawn=spawn, exit=exitp, gnames=GNAMES), open(f'{OUT}/layout.json', 'w'))
np.save(f'{OUT}/gtype_sub.npy', gtype)

# ---------------- top-down map image ----------------
COL = {GRASS: (74, 78, 52), ROAD: (122, 101, 72), YARD: (112, 96, 74), STONE: (128, 122, 112), MUD: (70, 58, 44), WATER: (40, 62, 78), FOREST: (40, 52, 34), CURSED: (62, 46, 60), FIELD: (92, 76, 48)}
sc = 6
img = Image.new('RGB', (W * sc, H * sc))
px = img.load()
arr = np.zeros((H, W, 3), np.uint8)
for t, c in COL.items(): arr[ground == t] = c
arr[blocked & (ground != WATER)] = (arr[blocked & (ground != WATER)] * 0.55).astype(np.uint8)
img = Image.fromarray(arr).resize((W * sc, H * sc), Image.NEAREST)
d = ImageDraw.Draw(img)
try: font = ImageFont.truetype('/usr/share/fonts/truetype/sand-box/google/Nanum Gothic/NanumGothic-Bold.ttf', 15)
except Exception: font = ImageFont.load_default()
for p in props:
    if p[0].startswith('veg_grass'): continue
    b = META[p[0]]['bbox_game']; x, y = p[1], p[2]
    col = (210, 190, 150) if p[0].startswith('bld') else (60, 110, 60) if 'tree_pine' in p[0] or 'bamboo' in p[0] or 'bush' in p[0] else (160, 150, 140)
    d.rectangle([(x + b[0]) * sc, (y + b[1]) * sc, (x + b[2]) * sc, (y + b[3]) * sc], outline=col)
for i, r in enumerate(ROOMS):
    col = (90, 200, 255) if r.get('safe') else (255, 80, 80)
    d.rectangle([r['x'] * sc, r['y'] * sc, (r['x'] + r['w']) * sc, (r['y'] + r['h']) * sc], outline=col, width=2)
    d.text((r['x'] * sc + 3, r['y'] * sc + 2), r['name'], fill=col, font=font)
d.ellipse([(spawn[0] - 1.5) * sc, (spawn[1] - 1.5) * sc, (spawn[0] + 1.5) * sc, (spawn[1] + 1.5) * sc], fill=(255, 255, 255))
d.ellipse([(exitp[0] - 2) * sc, (exitp[1] - 2) * sc, (exitp[0] + 2) * sc, (exitp[1] + 2) * sc], fill=(120, 230, 255))
img.save(f'{OUT}/map_topdown.png')
print('ok')
