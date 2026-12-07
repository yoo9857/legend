// 손으로 만든 맵(지상 마을 서관진)의 그림: 미리 구운 바닥 이미지 조각 + 건물·나무 같은 장식물 스프라이트.
// 그림은 3D 에셋을 블렌더에서 2:1 아이소메트릭(30°)으로 렌더해 public/assets/env/ 에 넣은 것이다.
// 무작위 던전은 이 파일을 쓰지 않는다(기존 코드 그림 그대로).
import type { GameMap, MapProp } from '../sim/map.ts';
import { ENV_GROUND, ENV_SPRITES } from './env-sprites.ts';

const images = new Map<string, HTMLImageElement | null>(); // null = 불러오는 중

function image(path: string): HTMLImageElement | undefined {
  const got = images.get(path);
  if (got) return got;
  if (got === null) return undefined;
  images.set(path, null);
  const img = new Image();
  img.onload = () => images.set(path, img);
  img.src = path;
  return undefined;
}

/**
 * 바닥: 월드 (0,0) 이 화면 (zx, zy) 에 오도록 미리 구운 조각을 깐다. 화면 밖 조각은 불러오지도 않는다.
 * 바닥 이미지 좌표계는 sprites.ts 의 buildIsoFloor 와 같다(가로 원점 ox = 맵 높이 × 32).
 */
export function drawEnvGround(ctx: CanvasRenderingContext2D, zx: number, zy: number, W: number, H: number): void {
  const { chunk, ox, oy, chunks } = ENV_GROUND;
  const bx = zx - ox;
  const by = zy - oy;
  for (const id of chunks) {
    const [cx, cy] = id.split('_').map(Number);
    const x = bx + cx * chunk;
    const y = by + cy * chunk;
    if (x > W || y > H || x + chunk < 0 || y + chunk < 0) continue;
    const img = image(`/assets/env/ground_${id}.jpg`);
    if (img) ctx.drawImage(img, x, y);
  }
}

type Sprite = { depth: number; draw: () => void };

/**
 * 장식물 스프라이트 목록. 깊이(x + y) 순으로 인물과 섞어 그린다.
 * layer 0(다리, 뼈 무더기처럼 바닥에 붙은 것)은 under 로 따로 돌려줘 인물보다 먼저 그린다.
 * me: 내 캐릭터의 화면 위치와 깊이. 내 앞을 가리는 건물·나무는 반투명하게 한다.
 */
export function envSprites(
  ctx: CanvasRenderingContext2D,
  map: GameMap,
  sx: (x: number, y: number) => number,
  sy: (x: number, y: number) => number,
  W: number,
  H: number,
  me: { x: number; y: number; depth: number } | undefined,
): { under: Sprite[]; sorted: Sprite[] } {
  const under: Sprite[] = [];
  const sorted: Sprite[] = [];
  for (const p of map.props ?? []) {
    const meta = ENV_SPRITES[p.key];
    if (!meta) continue;
    const [w, h, ax, ay, layer] = meta;
    const x = sx(p.x, p.y) - ax;
    const y = sy(p.x, p.y) - ay;
    if (x > W || y > H || x + w < 0 || y + h < 0) continue;
    const depth = p.x + p.y;
    const hides = !!me && layer > 0 && depth > me.depth && me.x > x + w * 0.15 && me.x < x + w * 0.85 && me.y > y && me.y - 40 < y + h - 10;
    const s = { depth, draw: () => drawProp(ctx, p, x, y, w, h, hides ? 0.4 : 1) };
    (layer === 0 ? under : sorted).push(s);
  }
  return { under, sorted };
}

function drawProp(ctx: CanvasRenderingContext2D, p: MapProp, x: number, y: number, w: number, h: number, alpha: number): void {
  const img = image(`/assets/env/${p.key}.png`);
  if (!img) return;
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, x, y, w, h);
  ctx.globalAlpha = 1;
}

/** 미니맵 바닥 색(바닥 종류 번호 순서는 village-data 생성 스크립트와 같다) */
export const GROUND_MINI_COLOR = ['#4a4e34', '#7a6548', '#70604a', '#807a70', '#463a2c', '#2b4a5e', '#2c3a26', '#45303f', '#5c4c30'];
