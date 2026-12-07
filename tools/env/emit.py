# Downscale sprites (2x -> 1x, trimmed), write public/assets/env/*, and generate TS data modules.
import json, os, shutil
import numpy as np
from PIL import Image
ROOT = '/workspace/legend-game-map'
GAME = sys_game = os.environ.get('GAME', f'{ROOT}/work/legend')
L = json.load(open(f'{ROOT}/out/layout.json'))
G = json.load(open(f'{ROOT}/out/ground_meta.json'))
META = json.load(open(f'{ROOT}/sprites_raw/meta.json'))
ENV = f'{GAME}/public/assets/env'; os.makedirs(ENV, exist_ok=True)
GROUND_LAYER = {'prop_bones_skulls', 'prop_bridge_stone', 'prop_bridge_wood'}

used = sorted({p[0] for p in L['props']})
sprites = {}
for key in used:
    m = META[key]
    im = Image.open(f'{ROOT}/sprites_raw/{key}.png').convert('RGBA')
    im = im.resize((round(im.width / 2), round(im.height / 2)), Image.LANCZOS)
    a = np.asarray(im)[..., 3]
    ys, xs = np.nonzero(a > 3)
    x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    im = im.crop((x0, y0, x1, y1))
    im.save(f'{ENV}/{key}.png', optimize=True)
    ax = m['ax2x'] / 2 - x0; ay = m['ay2x'] / 2 - y0
    sprites[key] = [im.width, im.height, round(ax, 1), round(ay, 1), 0 if m['obj'] in GROUND_LAYER else 1]
for c in G['chunks']:
    shutil.copy(f'{ROOT}/out/ground/ground_{c}.jpg', f'{ENV}/ground_{c}.jpg')

# ---- village-data.ts ----
ground = np.array(L['ground']); blocked = np.array(L['blocked'], bool)
code = (ground * 2 + (~blocked).astype(int)).ravel()
runs = []; prev = code[0]; n = 0
for c in code:
    if c == prev: n += 1
    else: runs.append(f'{chr(97 + prev)}{n}'); prev = c; n = 1
runs.append(f'{chr(97 + prev)}{n}')
cells = ''.join(runs)
keys = used; kidx = {k: i for i, k in enumerate(keys)}
props = ','.join(f'[{kidx[k]},{x},{y}]' for k, x, y in L['props'])
rooms = ',\n    '.join(json.dumps([r['name'], r['x'], r['y'], r['w'], r['h'], 1 if r.get('safe') else 0], ensure_ascii=False) for r in L['rooms'])
zones = ',\n    '.join(json.dumps([z['name'], z['x0'], z['y0'], z['x1'], z['y1']], ensure_ascii=False) for z in L['zones'] if z['id'] != 'outer')
cells_lines = '\n'.join("    '" + cells[i:i + 160] + "' +" for i in range(0, len(cells), 160)).rstrip(' +')
ts = f"""// 자동 생성 파일 — 직접 고치지 말 것. (만든 곳: 마을 맵 생성 스크립트 layout.py / emit.py)
// 지상 마을 "서관진" {L['w']}×{L['h']}칸(1칸 = 1m). 바닥 종류: {', '.join(f'{i} {n}' for i, n in enumerate(L['gnames']))}
export const VILLAGE: {{
  name: string;
  w: number;
  h: number;
  cells: string;
  keys: string[];
  props: [number, number, number][];
  rooms: [string, number, number, number, number, number][];
  zones: [string, number, number, number, number][];
  spawn: [number, number];
  exit: [number, number];
}} = {{
  name: '서관진',
  w: {L['w']},
  h: {L['h']},
  // 칸: 글자 = 'a' + (바닥 종류 * 2 + 걸을 수 있으면 1), 숫자 = 반복 횟수 (가로줄 순서)
  cells:
{cells_lines},
  keys: {json.dumps(keys)},
  // [keys 번호, x, y] — 그림 원점(바닥 중심)의 월드 좌표
  props: [{props}],
  // [이름, x, y, 너비, 높이, 안전(요괴 없음)=1]. 0번 = 시작(우물 광장), 1번 = 출구(창성 폐허 제단, 수문장)
  rooms: [
    {rooms},
  ],
  // [이름, x0, y0, x1, y1] — 앞의 것이 우선
  zones: [
    {zones},
  ],
  spawn: [{L['spawn'][0]}, {L['spawn'][1]}],
  exit: [{L['exit'][0]}, {L['exit'][1]}],
}};
"""
open(f'{GAME}/src/sim/village-data.ts', 'w').write(ts)

sp = ',\n  '.join(f"{k}: {json.dumps(v)}" for k, v in sprites.items())
ts2 = f"""// 자동 생성 파일 — 직접 고치지 말 것. (만든 곳: 마을 맵 생성 스크립트 emit.py)
// 마을 장식물 그림 public/assets/env/<이름>.png 의 크기와 원점.
// [너비, 높이, 원점 x, 원점 y, 층(0 = 바닥에 붙어 인물보다 먼저 그림, 1 = 깊이 순)]
// 원점 = 3D 에셋의 바닥 중심이 그림에서 놓이는 픽셀. 1칸(1m) = 마름모 64×32 px 기준.
export const ENV_SPRITES: Record<string, [number, number, number, number, number]> = {{
  {sp},
}};

/** 미리 구운 바닥 조각: public/assets/env/ground_<x>_<y>.jpg, 한 변 chunk px. 좌표계는 sprites.ts buildIsoFloor 와 같다. */
export const ENV_GROUND = {{
  chunk: {G['chunk']},
  ox: {G['ox']},
  oy: {G['oy']},
  chunks: {json.dumps(G['chunks'])},
}};
"""
open(f'{GAME}/src/client/env-sprites.ts', 'w').write(ts2)
tot = sum(os.path.getsize(f'{ENV}/{f}') for f in os.listdir(ENV))
print('sprites', len(sprites), 'ground chunks', len(G['chunks']), 'env MB', round(tot / 1e6, 1), 'cells chars', len(cells), 'props', len(L['props']))
