import type { GameMap, MapProp } from '../sim/map.ts';
import { ENV_GROUND, ENV_SPRITES } from './env-sprites.ts';

const images = new Map<string, HTMLImageElement | null>();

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

export const GROUND_MINI_COLOR = ['#4a4e34', '#7a6548', '#70604a', '#807a70', '#463a2c', '#2b4a5e', '#2c3a26', '#45303f', '#5c4c30'];
