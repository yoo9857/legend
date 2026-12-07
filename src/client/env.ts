import type { MapProp } from '../sim/map.ts';
import { ENV_GROUND, ENV_SPRITES } from './env-sprites.ts';

const images = new Map<string, HTMLImageElement | null>();
let revealCanvas: HTMLCanvasElement | undefined;
let revealContext: CanvasRenderingContext2D | undefined;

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

type GroundAtlas = { chunk: number; ox: number; oy: number; chunks: string[] };
const groundChunks = new WeakMap<GroundAtlas, { id: string; dx: number; dy: number }[]>();

function chunkPositions(atlas: GroundAtlas) {
  let positions = groundChunks.get(atlas);
  if (!positions) {
    positions = atlas.chunks.map(id => {
      const [x,y] = id.split('_').map(Number);
      return { id, dx:x*atlas.chunk-atlas.ox, dy:y*atlas.chunk-atlas.oy };
    });
    groundChunks.set(atlas,positions);
  }
  return positions;
}

export function drawEnvGround(ctx: CanvasRenderingContext2D, zx: number, zy: number, W: number, H: number, root = '/assets/env/', atlas: GroundAtlas = ENV_GROUND, kind: "ground" | "glow" = "ground"): void {
  const { chunk } = atlas;
  for (const { id, dx, dy } of chunkPositions(atlas)) {
    const x = zx + dx;
    const y = zy + dy;
    if (x > W || y > H || x + chunk < 0 || y + chunk < 0) continue;
    const img = image(`${root}${kind}_${id}.${kind === "ground" ? "jpg" : "png"}`);
    if (img) ctx.drawImage(img, x, y);
  }
}

export type EnvLighting = { canvas: HTMLCanvasElement; revision: number };
type Surface = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; revision: number; key: string };
const litProps = new WeakMap<MapProp, Surface>();

function lightProp(p: MapProp, img: HTMLImageElement, x: number, y: number, w: number, h: number, ctx: CanvasRenderingContext2D, lighting: EnvLighting): CanvasImageSource {
  let surface = litProps.get(p);
  if (!surface) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w);
    canvas.height = Math.ceil(h);
    const paint = canvas.getContext('2d');
    if (!paint) return img;
    surface = { canvas, ctx: paint, key: '', revision: -1 };
    litProps.set(p, surface);
  }
  if (surface.revision !== lighting.revision || surface.key !== p.key) {
    const paint = surface.ctx;
    paint.clearRect(0, 0, surface.canvas.width, surface.canvas.height);
    paint.drawImage(img, 0, 0, w, h);
    paint.globalCompositeOperation = 'source-atop';
    const scaleX = lighting.canvas.width / ctx.canvas.width;
    const scaleY = lighting.canvas.height / ctx.canvas.height;
    paint.drawImage(lighting.canvas, x*scaleX, y*scaleY, w*scaleX, h*scaleY, 0, 0, w, h);
    paint.globalCompositeOperation = 'source-over';
    surface.key = p.key;
    surface.revision = lighting.revision;
  }
  return surface.canvas;
}

const TILE_OVERHEAD = 62;
export type EnvEye = { x: number; y: number; depth: number };
type Sprite = { depth: number; draw: () => void };

export function envSprites(
  ctx: CanvasRenderingContext2D,
  map: { props?: MapProp[] },
  sx: (x: number, y: number) => number,
  sy: (x: number, y: number) => number,
  W: number,
  H: number,
  me: { x: number; y: number; depth: number } | undefined,
  atlas = ENV_SPRITES,
  root = '/assets/env/',
  cave = false,
  lighting?: EnvLighting,
  canopy?: {keys: string[]; occupants: EnvEye[]},
): { under: Sprite[]; sorted: Sprite[] } {
  const under: Sprite[] = [];
  const sorted: Sprite[] = [];
  for (const p of map.props ?? []) {
    const meta = atlas[p.key];
    if (!meta) continue;
    const [w, h, ax, ay, layer] = meta;
    const x = sx(p.x, p.y) - ax;
    const y = sy(p.x, p.y) - ay;
    if (x > W || y > H || x + w < 0 || y + h < 0) continue;
    const wall = cave && p.key.startsWith('wall_');
    const depth = p.x + p.y + (wall ? 0.65 : 0);
    const hides = !!me && layer > 0 && depth > me.depth && me.x > x + w * (cave ? .02 : .15) && me.x < x + w * (cave ? .98 : .85) && me.y > y && me.y - (cave ? 78 : 40) < y + h - (cave ? 0 : 10);
    const overlap = canopy?.keys.includes(p.key) && canopy.occupants.some(a =>
      depth > a.depth && a.x > x+w*.12 && a.x < x+w*.88 && a.y-TILE_OVERHEAD < y+h && a.y > y+h*.35);
    const s = { depth, draw: () => drawProp(ctx, p, x, y, w, h, overlap ? .36 : hides && !cave ? .4 : 1, root, hides && cave ? me : undefined, lighting) };
    (layer === 0 ? under : sorted).push(s);
  }
  return { under, sorted };
}

function drawProp(ctx: CanvasRenderingContext2D, p: MapProp, x: number, y: number, w: number, h: number, alpha: number, root: string, reveal?: { x: number; y: number }, lighting?: EnvLighting): void {
  const raw = image(`${root}${p.key}.png`);
  if (!raw) return;
  const img = lighting ? lightProp(p, raw, x, y, w, h, ctx, lighting) : raw;
  if (reveal) {
    if (!revealCanvas) {
      revealCanvas = document.createElement('canvas');
      revealContext = revealCanvas.getContext('2d') ?? undefined;
    }
    const cut = revealContext;
    if (cut) {
      const width = Math.ceil(w);
      const height = Math.ceil(h);
      if (revealCanvas.width < width || revealCanvas.height < height) {
        revealCanvas.width = Math.max(revealCanvas.width, width);
        revealCanvas.height = Math.max(revealCanvas.height, height);
      }
      cut.clearRect(0, 0, width, height);
      cut.drawImage(img, 0, 0, w, h);
      const rx = reveal.x - x;
      const ry = reveal.y - y - 34;
      const gradient = cut.createRadialGradient(rx, ry, 38, rx, ry, 123);
      gradient.addColorStop(0, 'rgba(0,0,0,0.96)');
      gradient.addColorStop(.54, 'rgba(0,0,0,0.62)');
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      cut.globalCompositeOperation = 'destination-out';
      cut.fillStyle = gradient;
      cut.fillRect(0, 0, width, height);
      cut.globalCompositeOperation = 'source-over';
      ctx.drawImage(revealCanvas, 0, 0, width, height, x, y, width, height);
      return;
    }
  }
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, x, y, w, h);
  ctx.globalAlpha = 1;
}

export const GROUND_MINI_COLOR = ['#4a4e34', '#7a6548', '#70604a', '#807a70', '#463a2c', '#2b4a5e', '#2c3a26', '#45303f', '#5c4c30'];
