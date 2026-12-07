import { isWall } from '../sim/map.ts';
import { drawBladeSwing, loadBladeSwing } from './blade-motion.ts';
import type { BladeSwing } from './blade-motion.ts';
import type { GameMap } from '../sim/map.ts';
import type { ClassId } from '../sim/types.ts';
import { MONSTERS } from '../data/content.ts';

export const TILE = 48;
const U = TILE / 48;
const OUTLINE = '#15101a';

const SPRITE_TILES: Record<string, number> = { blade: 1.5, archer: 1.5, mystic: 1.5, imp: 1.1, hound: 0.9, wraith: 1.5, ogre: 2, serpent: 2.4 };
const DIRECTIONAL = Object.keys(SPRITE_TILES);
for (const [id, d] of Object.entries(MONSTERS)) if (d.look) SPRITE_TILES[id] = SPRITE_TILES[d.look] * (d.scale ?? 1);
const images: Record<string, HTMLImageElement> = {};
const dirImages: Record<string, HTMLImageElement[]> = {};
const DIR_FRAME_TILES = 2.6;
let loaded = false;

export function loadSprites(): void {
  if (loaded) return;
  loaded = true;
  loadBladeSwing();
  for (const key of Object.keys(SPRITE_TILES)) {
    const img = new Image();
    img.onload = () => {
      images[key] = img;
    };
    img.src = `/assets/${key}.png`;
    for (let d = 0; d < 8 && DIRECTIONAL.includes(key); d++) {
      const di = new Image();
      di.onload = () => {
        (dirImages[key] ??= [])[d] = di;
      };
      di.src = `/assets/${key}/idle_${d}_00.png`;
    }
  }
}

export function dirIndex(sx: number, sy: number): number {
  const a = Math.atan2(-sx, sy);
  return ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
}

function drawDirSprite(ctx: CanvasRenderingContext2D, key: string, x: number, y: number, dir: number): boolean {
  const set = dirImages[key];
  const img = set?.[dir] ?? set?.find(Boolean);
  if (!img) return false;
  const h = DIR_FRAME_TILES * (SPRITE_TILES[key] / 1.5) * TILE;
  const w = (img.width / img.height) * h;
  ctx.drawImage(img, x - w / 2, y - h * 0.86, w, h);
  return true;
}

export const hasOwnImage = (key: string) => !!images[key];

export function drawImageSprite(ctx: CanvasRenderingContext2D, key: string, x: number, y: number, flip: number): boolean {
  const img = images[key];
  if (!img) return false;
  const h = SPRITE_TILES[key] * TILE;
  const w = (img.width / img.height) * h;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip, 1);
  ctx.drawImage(img, -w / 2, -h, w, h);
  ctx.restore();
  return true;
}

const HEIGHT: Record<string, number> = { blade: 62, archer: 62, mystic: 64, imp: 46, hound: 32, wraith: 60, ogre: 84, serpent: 74 };

export function figureHeight(key: string): number {
  if (dirImages[key]) return SPRITE_TILES[key] * TILE * 1.15;
  return images[key] ? SPRITE_TILES[key] * TILE : (HEIGHT[key] ?? 60) * U;
}

type Ctx = CanvasRenderingContext2D;

function circle(ctx: Ctx, x: number, y: number, r: number, fill: string, stroke = true): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) ctx.stroke();
}

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, stroke = true): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) ctx.stroke();
}

function poly(ctx: Ctx, pts: number[], fill: string, stroke = true): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) ctx.stroke();
}

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, width: number): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
}

function shadow(ctx: Ctx, x: number, y: number, rx: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx * U, rx * 0.38 * U, 0, 0, Math.PI * 2);
  ctx.fill();
}

function begin(ctx: Ctx, x: number, y: number, flip: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip * U, U);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
}

export function drawPlayer(ctx: Ctx, x: number, y: number, cls: ClassId, color: string, fx: number, fy: number, moving: boolean, now: number, alive: boolean, swing?: BladeSwing): void {
  const side = Math.abs(fx) >= Math.abs(fy);
  const flip = fx < 0 ? -1 : 1;
  const back = !side && fy < 0;
  shadow(ctx, x, y, alive ? 14 : 20);
  ctx.globalAlpha = alive ? 1 : 0.45;
  if ((alive && cls === 'blade' && swing && drawBladeSwing(ctx, x, y, DIR_FRAME_TILES * TILE, now, swing)) ||
      drawDirSprite(ctx, cls, x, y, dirIndex(fx, fy)) || drawImageSprite(ctx, cls, x, y, flip)) {
    ctx.globalAlpha = 1;
    return;
  }
  begin(ctx, x, y, flip);
  if (!alive) {
    ctx.translate(-22, -6);
    ctx.rotate(Math.PI / 2);
  }
  const ph = moving && alive ? now / 85 : 0;
  const step = Math.sin(ph) * 4;
  const bob = moving && alive ? -Math.abs(Math.sin(ph)) * 2 : Math.sin(now / 520) * 0.7;

  ctx.fillStyle = '#2b2530';
  ctx.fillRect(-7, -12, 6, 12 - Math.max(0, step));
  ctx.fillRect(1, -12, 6, 12 - Math.max(0, -step));
  poly(ctx, [-9, -37 + bob, 9, -37 + bob, 13, -9, -13, -9], color);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(-2, -36 + bob, 4, 26);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fillRect(-11.5, -23 + bob * 0.5, 23, 3.5);

  if (cls === 'blade') {
    line(ctx, 11, -22 + bob, 16, -27 + bob, '#6b4a2a', 4);
    line(ctx, 16, -27 + bob, 31, -44 + bob, '#dfe6ee', 3.5);
    line(ctx, 13, -30 + bob, 19, -24 + bob, '#c9a24a', 3);
  } else if (cls === 'archer') {
    ctx.beginPath();
    ctx.arc(10, -26 + bob, 15, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    line(ctx, 16.5, -40 + bob, 16.5, -12 + bob, '#e8e4d8', 1);
  } else {
    line(ctx, 14, -4, 14, -54 + bob, '#6b4a2a', 3);
    const glow = ctx.createRadialGradient(14, -57 + bob, 1, 14, -57 + bob, 11);
    glow.addColorStop(0, 'rgba(160,220,255,0.95)');
    glow.addColorStop(1, 'rgba(160,220,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(2, -69 + bob, 24, 24);
    circle(ctx, 14, -57 + bob, 3.5, '#eaf6ff');
  }
  line(ctx, 8, -32 + bob, 12, -23 + bob, color, 5);

  const hy = -45 + bob;
  circle(ctx, 0, hy, 9, back ? '#1d1820' : '#f0cfa8');
  if (!back) {
    ctx.fillStyle = '#1d1820';
    if (side) {
      ctx.fillRect(3, hy - 2, 2.5, 3);
    } else {
      ctx.fillRect(-4.5, hy - 1, 2.5, 3);
      ctx.fillRect(2, hy - 1, 2.5, 3);
    }
  }
  if (cls === 'blade') {
    ctx.beginPath();
    ctx.arc(0, hy, 9, Math.PI, Math.PI * 2);
    ctx.fillStyle = '#1d1820';
    ctx.fill();
    circle(ctx, 0, hy - 11, 3.5, '#1d1820');
    ctx.fillStyle = '#c23b3b';
    ctx.fillRect(-9, hy - 3, 18, 3);
  } else if (cls === 'archer') {
    poly(ctx, [-17, hy - 3, 17, hy - 3, 0, hy - 17], '#c9a868');
  } else {
    oval(ctx, 0, hy - 6, 15, 3.5, '#1d1820');
    poly(ctx, [-7, hy - 6, 7, hy - 6, 6, hy - 18, -6, hy - 18], '#1d1820');
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

export function drawMonster(ctx: Ctx, x: number, y: number, type: string, flip: number, moving: boolean, now: number, angry: boolean): void {
  const ph = moving ? now / 80 : 0;
  const idle = Math.sin(now / 420 + x) * 1;
  const eye = angry ? '#ff3b30' : '#ffe27a';

  if (type === 'wraith') {
    shadow(ctx, x, y, 11);
    ctx.globalAlpha = 0.82;
    if (!drawImageSprite(ctx, type, x, y, flip)) {
      begin(ctx, x, y, flip);
      const f = Math.sin(now / 300 + x) * 3 - 8;
      const hem: number[] = [-9, -38 + f];
      hem.push(9, -38 + f, 14, -8 + f);
      for (let i = 3; i >= -3; i--) hem.push(i * 4.5, -8 + f + (i % 2 === 0 ? 6 : 0) + Math.sin(now / 150 + i) * 1.5);
      hem.push(-14, -8 + f);
      poly(ctx, hem, '#dfe9f5');
      circle(ctx, 0, -46 + f, 9, '#eef3f8');
      poly(ctx, [-10, -50 + f, 10, -50 + f, 12, -26 + f, 6, -28 + f, 5, -44 + f, -5, -44 + f, -6, -28 + f, -12, -26 + f], '#17131c');
      ctx.fillStyle = eye;
      ctx.fillRect(-4, -47 + f, 3, 2.5);
      ctx.fillRect(1.5, -47 + f, 3, 2.5);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (type === 'hound') {
    shadow(ctx, x, y, 17);
    if (drawImageSprite(ctx, type, x, y, flip)) return;
    begin(ctx, x, y, flip);
    const s = Math.sin(ph) * 3;
    ctx.fillStyle = '#7a2f14';
    for (const [lx, k] of [[-12, 1], [-6, -1], [6, 1], [12, -1]]) ctx.fillRect(lx - 2 + s * k * 0.6, -9, 4, 9);
    const fl = Math.sin(now / 70) * 2;
    poly(ctx, [-15, -16, -26, -24 - fl, -21, -15, -28, -10 + fl, -15, -9], '#ffb52e');
    oval(ctx, 0, -14 + idle * 0.5, 16, 8.5, '#d9531e');
    poly(ctx, [-8, -22, -2, -29 - fl, 2, -22, 7, -27 + fl, 9, -20], '#ffb52e');
    circle(ctx, 16, -20 + idle * 0.5, 8, '#e2672e');
    poly(ctx, [11, -26, 13, -34, 17, -27], '#7a2f14');
    poly(ctx, [17, -27, 21, -34, 22, -25], '#7a2f14');
    poly(ctx, [22, -20, 29, -18, 22, -15], '#e2672e');
    ctx.fillStyle = eye;
    ctx.fillRect(17, -23 + idle * 0.5, 3, 2.5);
    ctx.restore();
    return;
  }

  if (type === 'serpent') {
    shadow(ctx, x, y, 30);
    if (drawImageSprite(ctx, type, x, y, flip)) return;
    begin(ctx, x, y, flip);
    for (let i = 7; i >= 1; i--) {
      const a = i * 0.9 + now / 500;
      circle(ctx, -i * 6 + Math.cos(a) * 6, -10 - Math.abs(Math.sin(a)) * 5 - (7 - i) * 3.2, 5 + (7 - i) * 1.5, i % 2 ? '#2fa37a' : '#27906b');
    }
    const hy = -52 + Math.sin(now / 350) * 3;
    line(ctx, 2, -34, 12, hy + 8, '#2fa37a', 15);
    oval(ctx, 16, hy, 15, 11, '#37b88a');
    oval(ctx, 22, hy + 5, 9, 5, '#cfe9c0');
    poly(ctx, [6, hy - 9, 2, hy - 22, 11, hy - 11], '#e9e2d0');
    poly(ctx, [14, hy - 10, 14, hy - 24, 20, hy - 10], '#e9e2d0');
    line(ctx, 29, hy + 2, 40, hy - 4 + Math.sin(now / 200) * 2, '#e9e2d0', 1.5);
    ctx.fillStyle = eye;
    ctx.fillRect(18, hy - 5, 5, 4);
    ctx.restore();
    return;
  }

  const big = type === 'ogre';
  shadow(ctx, x, y, big ? 24 : 13);
  if (drawImageSprite(ctx, type, x, y, flip)) return;
  begin(ctx, x, y, flip);
  const k = big ? 1.75 : 1;
  ctx.scale(k, k);
  ctx.lineWidth = 1.5 / k;
  const body = big ? '#6f7d3f' : '#8a5cc4';
  const dark = big ? '#4c572a' : '#5d3a8a';
  const s = Math.sin(ph) * 3;
  const bob = moving ? -Math.abs(Math.sin(ph)) * 1.5 : idle;
  ctx.fillStyle = dark;
  ctx.fillRect(-7, -9, 5, 9 - Math.max(0, s));
  ctx.fillRect(2, -9, 5, 9 - Math.max(0, -s));
  if (big) {
    line(ctx, 11, -18 + bob, 21, -40 + bob, '#5b3d20', 6);
    circle(ctx, 21, -40 + bob, 5, '#6b4a2a');
  }
  oval(ctx, 0, -18 + bob, 11, 11, body);
  if (big) {
    ctx.fillStyle = '#b8863b';
    ctx.fillRect(-10, -14 + bob, 20, 5);
  }
  line(ctx, 9, -22 + bob, 13, -14 + bob, body, 4);
  line(ctx, -9, -22 + bob, -13, -14 + bob, body, 4);
  circle(ctx, 0, -33 + bob, 9, body);
  poly(ctx, [-7, -39 + bob, -10, -48 + bob, -3, -41 + bob], '#e9e2d0');
  poly(ctx, [7, -39 + bob, 10, -48 + bob, 3, -41 + bob], '#e9e2d0');
  ctx.fillStyle = eye;
  ctx.fillRect(-5, -35 + bob, 3.5, 3);
  ctx.fillRect(2, -35 + bob, 3.5, 3);
  ctx.fillStyle = '#1d1820';
  ctx.fillRect(-4, -29 + bob, 8, 2);
  if (big) {
    ctx.fillStyle = '#e9e2d0';
    ctx.fillRect(-4, -31 + bob, 2, 3);
    ctx.fillRect(2, -31 + bob, 2, 3);
  }
  ctx.restore();
}

export const ISO_W = 64;
export const ISO_H = 32;
export const WALL_H = 46;
export const isoX = (x: number, y: number) => ((x - y) * ISO_W) / 2;
export const isoY = (x: number, y: number) => ((x + y) * ISO_H) / 2;
export const unIso = (dx: number, dy: number) => ({ x: dx / ISO_W + dy / ISO_H, y: dy / ISO_H - dx / ISO_W });

const hash = (x: number, y: number) => ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0) % 1000;
const FLOOR = ['#35303f', '#38333f', '#322d3b', '#363142'];
const CAP = '#241e30';
const FACE_L = '#54486a';
const FACE_R = '#3e3452';

export type IsoFloor = { canvas: HTMLCanvasElement; ox: number; oy: number };

export function buildIsoFloor(map: GameMap): IsoFloor {
  const ox = map.h * (ISO_W / 2);
  const oy = 2;
  const cv = document.createElement('canvas');
  cv.width = (map.w + map.h) * (ISO_W / 2);
  cv.height = (map.w + map.h) * (ISO_H / 2) + 4;
  const g = cv.getContext('2d') as Ctx;
  const P = (x: number, y: number): [number, number] => [ox + isoX(x, y), oy + isoY(x, y)];
  const diamond = (x: number, y: number) => {
    g.beginPath();
    g.moveTo(...P(x, y));
    g.lineTo(...P(x + 1, y));
    g.lineTo(...P(x + 1, y + 1));
    g.lineTo(...P(x, y + 1));
    g.closePath();
  };

  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      if (isWall(map, x, y)) continue;
      const h = hash(x, y);
      diamond(x, y);
      g.fillStyle = FLOOR[h % FLOOR.length];
      g.fill();
      if (map.tint) {
        g.fillStyle = map.tint;
        g.fill();
      }
      g.strokeStyle = 'rgba(0,0,0,0.25)';
      g.lineWidth = 1;
      g.stroke();
      if (isWall(map, x - 1, y) || isWall(map, x, y - 1) || isWall(map, x - 1, y - 1)) {
        diamond(x, y);
        g.fillStyle = 'rgba(0,0,0,0.28)';
        g.fill();
      }
      const [cx, cy] = P(x + 0.5, y + 0.5);
      if (h % 9 === 0) {
        g.strokeStyle = 'rgba(0,0,0,0.35)';
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(cx - 12, cy - 3);
        g.lineTo(cx - 2, cy + 1);
        g.lineTo(cx + 3, cy + 7);
        g.stroke();
      } else if (h % 13 === 0) {
        g.fillStyle = 'rgba(90,130,80,0.18)';
        g.beginPath();
        g.ellipse(cx + 4, cy, 14, 6, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  for (const t of torches(map)) {
    const [cx, cy] = P(t.x + 0.5, t.y + 1.4);
    const glow = g.createRadialGradient(cx, cy, 2, cx, cy, ISO_W * 2.2);
    glow.addColorStop(0, 'rgba(255,170,80,0.28)');
    glow.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = glow;
    g.save();
    g.translate(cx, cy);
    g.scale(1, 0.5);
    g.translate(-cx, -cy);
    g.fillRect(cx - ISO_W * 2.3, cy - ISO_W * 2.3, ISO_W * 4.6, ISO_W * 4.6);
    g.restore();
  }
  return { canvas: cv, ox, oy };
}

function torches(map: GameMap): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (isWall(map, x, y) && !isWall(map, x, y + 1) && hash(x, y) % 6 === 0) out.push({ x, y });
  return out;
}

export function edgeWalls(map: GameMap): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      if (!isWall(map, x, y)) continue;
      let near = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!isWall(map, x + dx, y + dy)) near = true;
      if (near) out.push({ x, y });
    }
  return out;
}

export function drawWall(ctx: Ctx, map: GameMap, tx: number, ty: number, sx: number, sy: number, now: number, alpha: number): void {
  const hw = ISO_W / 2;
  const hh = ISO_H / 2;
  const H = WALL_H;
  const N = [sx, sy];
  const E = [sx + hw, sy + hh];
  const S = [sx, sy + ISO_H];
  const Wp = [sx - hw, sy + hh];
  const h = hash(tx, ty);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1;
  const openY = !isWall(map, tx, ty + 1);
  const openX = !isWall(map, tx + 1, ty);
  const face = (a: number[], b: number[], color: string) => {
    poly(ctx, [a[0], a[1], b[0], b[1], b[0], b[1] - H, a[0], a[1] - H], color);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    for (let r = 1; r < 3; r++) {
      const k = (H * r) / 3;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1] - k);
      ctx.lineTo(b[0], b[1] - k);
      ctx.stroke();
      const off = (r + tx + ty) % 2 ? 0.3 : 0.7;
      const mx = a[0] + (b[0] - a[0]) * off;
      const my = a[1] + (b[1] - a[1]) * off;
      ctx.beginPath();
      ctx.moveTo(mx, my - k);
      ctx.lineTo(mx, my - k + H / 3);
      ctx.stroke();
    }
    const grad = ctx.createLinearGradient(0, Math.min(a[1], b[1]) - H * 0.4, 0, Math.max(a[1], b[1]));
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.38)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.lineTo(b[0], b[1] - H);
    ctx.lineTo(a[0], a[1] - H);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  };
  if (openY) face(Wp, S, FACE_L);
  if (openX) face(S, E, FACE_R);
  poly(ctx, [N[0], N[1] - H, E[0], E[1] - H, S[0], S[1] - H, Wp[0], Wp[1] - H], CAP);
  if (openY) line(ctx, Wp[0], Wp[1] - H, S[0], S[1] - H, '#6e5f8a', 1.5);
  if (openX) line(ctx, S[0], S[1] - H, E[0], E[1] - H, '#5a4d72', 1.5);

  if (openY && h % 6 === 0) {
    const cx = (Wp[0] + S[0]) / 2;
    const cy = (Wp[1] + S[1]) / 2 - H * 0.55;
    ctx.globalAlpha = 1;
    const fl = Math.sin(now / 90 + tx) * 1.2;
    const glow = ctx.createRadialGradient(cx, cy - 3, 1, cx, cy - 3, 22);
    glow.addColorStop(0, 'rgba(255,190,90,0.55)');
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 22, cy - 25, 44, 44);
    ctx.fillStyle = '#3a2a1c';
    ctx.fillRect(cx - 2, cy, 4, 10);
    ctx.fillStyle = '#ffb52e';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 3, 4.5, 7 + fl, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff1b8';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 1.5, 2, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
