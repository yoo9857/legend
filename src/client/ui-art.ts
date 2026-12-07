import { ITEM_BASES } from '../data/content.ts';
import { loadedIcon, preloadIcons } from './icons.ts';

export type Rect = { x: number; y: number; w: number; h: number };
export type Fill = 'hp' | 'mp' | 'exp';
export type SlotKind = 'weapon' | 'evolved' | 'passive' | 'dash';

const SLOT_FRAME: Record<SlotKind, string> = { weapon: 'slot_weapon', evolved: 'slot_evolved', passive: 'slot_passive', dash: 'slot_dash' };
const FILL_COLOR: Record<Fill, string> = { hp: '#d8453c', mp: '#3f7fe0', exp: '#e8c15a' };
const DROP_ICON: Record<string, { id: string; size: number }> = {
  exp: { id: 'drop_exp', size: 16 },
  gold: { id: 'gold', size: 15 },
  potion: { id: 'drop_hp', size: 22 },
  item: { id: 'drop_pouch', size: 24 },
};
const FALLBACK_ROWS = [
  { dy: 0, h: 18 },
  { dy: 24, h: 14 },
  { dy: 44, h: 5 },
];
const CLEAR_ALPHA = 60;
const SHADE_RGB = '6,3,2';
const FRAME_SHADOW = { color: 'rgba(0,0,0,0.85)', blur: 9, dy: 2 };

export function preloadUiArt(): void {
  preloadIcons('frame', Object.values(SLOT_FRAME));
  preloadIcons('bar', ['vitals', 'boss', 'bar', 'fill_hp', 'fill_mp', 'fill_exp']);
  preloadIcons('hud', ['gold', 'kill', 'timer', 'statpt', 'treept', 'dash', ...Object.values(DROP_ICON).map((d) => d.id)]);
  preloadIcons('panel', ['minimap']);
  preloadIcons('plaque', ['title', 'toast']);
  preloadIcons('item', ITEM_BASES.map((b) => b.id));
  preloadIcons('role', ['blade', 'archer', 'mystic']);
}

export const itemArtId = (name: string): string | undefined => ITEM_BASES.find((b) => name.endsWith(b.name))?.id;

const holeCache = new Map<HTMLImageElement, Rect[]>();
const boardCache = new Map<HTMLImageElement, Rect>();
const BOARD = { dark: 90, solid: 200, share: 0.6, margin: 0.2 };

function pixels(img: HTMLImageElement): Uint8ClampedArray {
  const cv = document.createElement('canvas');
  cv.width = img.naturalWidth;
  cv.height = img.naturalHeight;
  const g = cv.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, cv.width, cv.height).data;
}

function longestRun(values: number[], above: number): [number, number] {
  let best: [number, number] = [0, values.length - 1];
  let bestLen = -1;
  let start = -1;
  values.forEach((v, i) => {
    if (v > above && start < 0) start = i;
    const ends = start >= 0 && (v <= above || i === values.length - 1);
    if (!ends) return;
    const end = v > above ? i : i - 1;
    if (end - start > bestLen) {
      best = [start, end];
      bestLen = end - start;
    }
    start = -1;
  });
  return best;
}

function boardOf(img: HTMLImageElement): Rect {
  const known = boardCache.get(img);
  if (known) return known;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const px = pixels(img);
  const dark = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return px[i + 3] > BOARD.solid && (px[i] + px[i + 1] + px[i + 2]) / 3 < BOARD.dark;
  };
  const x0 = Math.floor(w * BOARD.margin);
  const x1 = Math.ceil(w * (1 - BOARD.margin));
  const rowShare = Array.from({ length: h }, (_, y) => {
    let n = 0;
    for (let x = x0; x < x1; x++) if (dark(x, y)) n++;
    return n / (x1 - x0);
  });
  const [top, bottom] = longestRun(rowShare, BOARD.share);
  const colShare = Array.from({ length: w }, (_, x) => {
    let n = 0;
    for (let y = top; y <= bottom; y++) if (dark(x, y)) n++;
    return n / (bottom - top + 1);
  });
  const [left, right] = longestRun(colShare, BOARD.share);
  const rect = { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
  boardCache.set(img, rect);
  return rect;
}

function holesOf(img: HTMLImageElement): Rect[] {
  const known = holeCache.get(img);
  if (known) return known;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  g.drawImage(img, 0, 0);
  const alpha = g.getImageData(0, 0, w, h).data;
  const clear = (x: number, y: number) => alpha[(y * w + x) * 4 + 3] < CLEAR_ALPHA;
  const cx = w >> 1;
  const found: Rect[] = [];
  let y = 0;
  while (y < h) {
    if (!clear(cx, y)) {
      y++;
      continue;
    }
    const top = y;
    while (y < h && clear(cx, y)) y++;
    if (top === 0 || y === h) continue;
    const mid = (top + y) >> 1;
    let left = cx;
    while (left > 0 && clear(left - 1, mid)) left--;
    let right = cx;
    while (right < w - 1 && clear(right + 1, mid)) right++;
    if (left === 0 || right === w - 1) continue;
    found.push({ x: left, y: top, w: right - left + 1, h: y - top });
  }
  holeCache.set(img, found);
  return found;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function shadeBehind(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, strength = 0.7): void {
  const rx = w / 2;
  ctx.save();
  ctx.translate(x + rx, y + h / 2);
  ctx.scale(1, h / w);
  const g = ctx.createRadialGradient(0, 0, rx * 0.45, 0, 0, rx);
  g.addColorStop(0, `rgba(${SHADE_RGB},${strength})`);
  g.addColorStop(1, `rgba(${SHADE_RGB},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(-rx, -rx, w, w);
  ctx.restore();
}

function withShadow(ctx: CanvasRenderingContext2D, draw: () => void): void {
  ctx.save();
  ctx.shadowColor = FRAME_SHADOW.color;
  ctx.shadowBlur = FRAME_SHADOW.blur;
  ctx.shadowOffsetY = FRAME_SHADOW.dy;
  draw();
  ctx.restore();
}

export function drawFill(ctx: CanvasRenderingContext2D, fill: Fill, r: Rect, ratio: number): void {
  ctx.fillStyle = 'rgba(8,6,10,0.85)';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  const part = clamp01(ratio);
  if (part <= 0) return;
  const tex = loadedIcon('bar', `fill_${fill}`);
  if (tex) {
    ctx.drawImage(tex, 0, 0, tex.naturalWidth * part, tex.naturalHeight, r.x, r.y, r.w * part, r.h);
    return;
  }
  ctx.fillStyle = FILL_COLOR[fill];
  ctx.fillRect(r.x, r.y, r.w * part, r.h);
}

export function framedBar(ctx: CanvasRenderingContext2D, frame: 'bar' | 'boss', x: number, y: number, w: number, h: number, ratio: number, fill: Fill): Rect {
  const img = loadedIcon('bar', frame);
  const hole = img ? holesOf(img)[0] : undefined;
  if (!img || !hole) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    const r = { x, y, w, h };
    drawFill(ctx, fill, r, ratio);
    return r;
  }
  const k = w / hole.w;
  const r = { x, y: y + (h - hole.h * k) / 2, w, h: hole.h * k };
  const left = x - hole.x * k;
  const top = r.y - hole.y * k;
  if (frame === 'boss') shadeBehind(ctx, left - 40, top - 24, img.naturalWidth * k + 80, img.naturalHeight * k + 48, 0.8);
  drawFill(ctx, fill, r, ratio);
  withShadow(ctx, () => ctx.drawImage(img, left, top, img.naturalWidth * k, img.naturalHeight * k));
  return r;
}

export function drawVitals(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, ratios: number[]): { rows: Rect[]; bottom: number } {
  const fills: Fill[] = ['hp', 'mp', 'exp'];
  const img = loadedIcon('bar', 'vitals');
  const holes = img ? holesOf(img) : [];
  if (!img || holes.length < ratios.length) {
    const rows = FALLBACK_ROWS.slice(0, ratios.length).map((row) => ({ x, y: y + row.dy, w: w * 0.87, h: row.h }));
    rows.forEach((r, i) => {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
      drawFill(ctx, fills[i], r, ratios[i]);
    });
    const last = rows[rows.length - 1];
    return { rows, bottom: last.y + last.h };
  }
  const k = w / img.naturalWidth;
  shadeBehind(ctx, x - 40, y - 46, w + 80, img.naturalHeight * k + 92, 0.8);
  const rows = holes.slice(0, ratios.length).map((hole) => ({ x: x + hole.x * k, y: y + hole.y * k, w: hole.w * k, h: hole.h * k }));
  rows.forEach((r, i) => drawFill(ctx, fills[i], r, ratios[i]));
  withShadow(ctx, () => ctx.drawImage(img, x, y, w, img.naturalHeight * k));
  return { rows, bottom: y + img.naturalHeight * k };
}

export function drawSlot(ctx: CanvasRenderingContext2D, kind: SlotKind, x: number, y: number, size: number, pic: HTMLImageElement | undefined): Rect | undefined {
  const frame = loadedIcon('frame', SLOT_FRAME[kind]);
  const hole = frame ? holesOf(frame)[0] : undefined;
  if (!frame || !hole) return undefined;
  const kx = size / frame.naturalWidth;
  const ky = size / frame.naturalHeight;
  const r = { x: x + hole.x * kx, y: y + hole.y * ky, w: hole.w * kx, h: hole.h * ky };
  ctx.fillStyle = 'rgba(16,13,23,0.92)';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  if (pic) ctx.drawImage(pic, r.x - 1, r.y - 1, r.w + 2, r.h + 2);
  withShadow(ctx, () => ctx.drawImage(frame, x, y, size, size));
  return r;
}

export function minimapInsets(w: number, h: number): { l: number; t: number; r: number; b: number } {
  const img = loadedIcon('panel', 'minimap');
  const hole = img ? holesOf(img)[0] : undefined;
  if (!img || !hole) return { l: 0, t: 0, r: 0, b: 0 };
  const kx = w / hole.w;
  const ky = h / hole.h;
  return { l: hole.x * kx, t: hole.y * ky, r: (img.naturalWidth - hole.x - hole.w) * kx, b: (img.naturalHeight - hole.y - hole.h) * ky };
}

export function drawMinimapFrame(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): boolean {
  const img = loadedIcon('panel', 'minimap');
  if (!img) return false;
  const ins = minimapInsets(w, h);
  withShadow(ctx, () => ctx.drawImage(img, x - ins.l, y - ins.t, w + ins.l + ins.r, h + ins.t + ins.b));
  return true;
}

export function drawPlaque(ctx: CanvasRenderingContext2D, id: 'title' | 'toast', cx: number, cy: number, w: number): boolean {
  const img = loadedIcon('plaque', id);
  if (!img) return false;
  const k = w / img.naturalWidth;
  const b = boardOf(img);
  const left = cx - (b.x + b.w / 2) * k;
  const top = cy - (b.y + b.h / 2) * k;
  withShadow(ctx, () => ctx.drawImage(img, left, top, w, img.naturalHeight * k));
  return true;
}

export function drawHudIcon(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, size: number): boolean {
  const img = loadedIcon('hud', id);
  if (!img) return false;
  const k = size / Math.max(img.naturalWidth, img.naturalHeight);
  ctx.drawImage(img, x + (size - img.naturalWidth * k) / 2, y + (size - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
  return true;
}

export function drawDrop(ctx: CanvasRenderingContext2D, kind: string, x: number, y: number): boolean {
  const look = DROP_ICON[kind];
  if (!look) return false;
  return drawHudIcon(ctx, look.id, x - look.size / 2, y - look.size / 2, look.size);
}
