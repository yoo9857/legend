import { isWall, type GameMap } from '../sim/map.ts';
import { ISO_W, ISO_H, WALL_H, isoX, isoY, type IsoFloor } from './sprites.ts';

type Point = [number, number];
let art: { floor: HTMLImageElement; wall: HTMLImageElement } | undefined;
let started = false;

export function dungeonTerrainReady(): boolean {
  if (!started) {
    started = true;
    void Promise.all([
      loadArt('/assets/dungeon/monumental-v14-floor.png'),
      loadArt('/assets/dungeon/monumental-v14-wall.png'),
    ]).then(([floor, wall]) => { art = { floor, wall }; }).catch(() => undefined);
  }
  return art !== undefined;
}

function loadArt(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  return img.decode().then(() => img);
}

function isIsolatedRock(map: GameMap, x: number, y: number): boolean {
  return isWall(map, x, y) && !isWall(map, x - 1, y) && !isWall(map, x + 1, y) && !isWall(map, x, y - 1) && !isWall(map, x, y + 1);
}

function seed(x: number, y: number): number {
  let u = Math.imul(x + 97, 2246822519) ^ Math.imul(y - 47, 3266489917);
  u ^= u >>> 15;
  u = Math.imul(u, 668265263);
  return (u ^ (u >>> 13)) >>> 0;
}

function quad(q: Path2D, a: Point, b: Point, c: Point, d: Point): void {
  q.moveTo(...a); q.lineTo(...b); q.lineTo(...c); q.lineTo(...d); q.closePath();
}

export function buildMonumentalDungeonFloor(map: GameMap): IsoFloor {
  const ox = map.h * (ISO_W / 2), oy = 2;
  const canvas = document.createElement('canvas');
  canvas.width = (map.w + map.h) * ISO_W / 2;
  canvas.height = (map.w + map.h) * ISO_H / 2 + 4;
  const g = canvas.getContext('2d')!;
  const p = (x: number, y: number): Point => [ox + isoX(x, y), oy + isoY(x, y)];
  const walk = new Path2D(), shade = new Path2D();
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (isWall(map, x, y) && !isIsolatedRock(map, x, y)) continue;
    const a = p(x, y), b = p(x + 1, y), c = p(x + 1, y + 1), d = p(x, y + 1);
    quad(walk, a, b, c, d);
    if (isWall(map, x, y - 1)) quad(shade, a, b, p(x + 1, y + 0.26), p(x, y + 0.26));
    if (isWall(map, x - 1, y)) quad(shade, a, p(x + 0.26, y), p(x + 0.26, y + 1), d);
  }
  g.fillStyle = '#282324';
  g.fill(walk);
  const pattern = art && g.createPattern(art.floor, 'repeat');
  if (pattern && art) {
    const u = 8.9 / art.floor.naturalWidth, v = 8.9 / art.floor.naturalHeight;
    pattern.setTransform(new DOMMatrix([ISO_W * u / 2, ISO_H * u / 2, -ISO_W * v / 2, ISO_H * v / 2, ox, oy]));
    g.fillStyle = pattern;
    g.fill(walk);
  }
  g.save();
  g.clip(walk);
  g.fillStyle = 'rgba(9,5,13,0.24)';
  g.fill(shade);
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (!isLitWall(map, x, y)) continue;
    const [cx, cy] = p(x + 0.52, y + 1.28);
    g.save();
    g.translate(cx, cy);
    g.scale(1, 0.58);
    const pool = g.createRadialGradient(0, 0, 2, 0, 0, 87);
    pool.addColorStop(0, 'rgba(244,142,66,0.22)');
    pool.addColorStop(0.55, 'rgba(155,77,36,0.10)');
    pool.addColorStop(1, 'rgba(155,77,36,0)');
    g.fillStyle = pool;
    g.fillRect(-88, -88, 176, 176);
    g.restore();
  }
  g.restore();
  return { canvas, ox, oy };
}

function isLitWall(map: GameMap, x: number, y: number): boolean {
  return isWall(map, x, y) && !isWall(map, x, y + 1) && seed(x, y) % 10 === 0;
}

export const MONUMENTAL_WALL_HEIGHT = 187;

function ridge(x: number, y: number): number {
  const broad = 21 * Math.sin(x * 0.31 + y * 0.18) + 15 * Math.sin(x * 0.15 - y * 0.51 + 1.3);
  const broken = 8 * Math.sin(x * 1.56 + y * 1.71) + 4 * Math.cos(x * 2.41 - y * 1.24);
  return 113 + broad + broken;
}

function outline(points: Point[]): Path2D {
  const p = new Path2D();
  p.moveTo(...points[0]);
  for (const t of points.slice(1)) p.lineTo(...t);
  p.closePath();
  return p;
}

function spire(
  ctx: CanvasRenderingContext2D, texture: HTMLImageElement,
  tx: number, ty: number, sx: number, sy: number, alpha: number,
): void {
  const lot = seed(tx, ty);
  const height = 62 + lot % 57;
  const count = 7;
  const rings: { p: Point; depth: number; at: number }[][] = [];
  for (let tier = 0; tier < 4; tier++) {
    const z = [0, 0.27, 0.71, 1][tier] * height;
    const r = [0.47, 0.44, 0.31, 0.16][tier];
    const pts = [];
    for (let k = 0; k < count; k++) {
      const a = Math.PI * 2 * k / count + (lot % 360) * Math.PI / 180;
      const h = (seed(tx + k * 5 + tier, ty - k * 3) % 101) / 100;
      const radius = r * (0.71 + h * 0.31);
      const dx = Math.cos(a) * radius + 0.13 * tier / 3;
      const dy = Math.sin(a) * radius - 0.086 * tier / 3;
      const zJitter = tier === 0 ? 0 : (h - 0.48) * (tier === 3 ? 18 : 9);
      pts.push({p: [sx + isoX(0.5 + dx, 0.5 + dy), sy + isoY(0.5 + dx, 0.5 + dy) - z - zJitter] as Point, depth: dx + dy, at: a});
    }
    rings.push(pts);
  }
  ctx.save();
  ctx.globalAlpha *= alpha;
  const cast = ctx.createRadialGradient(sx, sy + 18, 0, sx, sy + 18, 28);
  cast.addColorStop(0, 'rgba(10,8,9,0.52)');
  cast.addColorStop(1, 'rgba(10,8,9,0)');
  ctx.fillStyle = cast;
  ctx.fillRect(sx - 28, sy - 10, 56, 57);
  const faces: { p: Point[]; depth: number; i: number; j: number }[] = [];
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < count; j++) {
    const k = (j + 1) % count, low = rings[i], high = rings[i + 1];
    if (Math.cos(low[j].at + Math.PI / count) + Math.sin(low[j].at + Math.PI / count) <= 0.04) continue;
    faces.push({p: [low[j].p, low[k].p, high[k].p, high[j].p], depth: (low[j].depth + low[k].depth) / 2, i, j});
  }
  faces.sort((a, b) => a.depth - b.depth || a.i - b.i);
  for (const f of faces) {
    const lo = Math.min(...f.p.map(t => t[0])), hi = Math.max(...f.p.map(t => t[0]));
    const top = Math.min(...f.p.map(t => t[1])), low = Math.max(...f.p.map(t => t[1]));
    const u = (lot >>> 2) % Math.max(1, texture.naturalWidth - 198);
    const v = (lot >>> 12) % Math.max(1, texture.naturalHeight - 652);
    ctx.save();
    ctx.clip(outline(f.p));
    ctx.drawImage(texture, u, v + (2-f.i)*140, 198, 230, lo, top, Math.max(1, hi-lo), Math.max(1, low-top));
    ctx.fillStyle = 'rgba(17,13,18,' + (f.j % 3 * 0.11 + (f.i === 0 ? 0.24 : 0.03)) + ')';
    ctx.fillRect(lo, top, hi-lo+1, low-top+1);
    ctx.restore();
  }
  const crown = rings[3].map(r => r.p);
  ctx.fillStyle = '#3e3330';
  ctx.fill(outline(crown));
  const center: Point = [sx + 3, sy + 17 - height + 5];
  ctx.fillStyle = '#26212a';ctx.fill(outline([center, ...crown.slice(2, 6)]));
  ctx.restore();
}

export function drawMonumentalDungeonWall(
  ctx: CanvasRenderingContext2D, map: GameMap, tx: number, ty: number,
  sx: number, sy: number, now: number, alpha: number,
): void {
  if (!art) return;
  const texture = art.wall;
  const isolated = isIsolatedRock(map, tx, ty);
  if (isolated) return spire(ctx, texture, tx, ty, sx, sy, alpha);
  const axisX = !isWall(map, tx, ty + 1);
  const axisY = !isWall(map, tx + 1, ty);
  if (!axisX && !axisY) return;
  const hw = ISO_W / 2, hh = ISO_H / 2;
  const depthAt = (x: number, y: number) => {
    const hard = seed(Math.floor(x * 2), Math.floor(y * 2)) / 4294967295;
    return 8 + hard * 6 + 3 * Math.sin(x * 1.6 + y * 0.72);
  };
  function slab(dx: number, dy: number, ax: 0 | 1) {
    const fromX = tx + dx, fromY = ty + dy;
    const sense = ax === 0 ? 1 : -1;
    const samples = [0, 0.29, 0.67, 1];
    const feet: Point[] = [], top: Point[] = [], crown: Point[] = [];
    for (const u of samples) {
      const x = fromX + (ax === 0 ? u : 0), y = fromY + (ax === 1 ? u : 0);
      const px = sx + isoX(x - tx, y - ty), py = sy + isoY(x - tx, y - ty);
      const h = ridge(x, y);
      const inset = depthAt(x, y);
      const upper = !(u > 0 && u < 1) ? 0 : Math.sin(x * 4.2 + y * 5.8) * 4;
      feet.push([px, py]);
      top.push([px, py - h + upper]);
      crown.push([px + sense * (inset * 0.75 * Math.sin(Math.PI * u) + 4), py - h - inset]);
    }
    const minX = Math.min(...top.map(p => p[0])), maxX = Math.max(...top.map(p => p[0]));
    const minY = Math.min(...top.map(p => p[1])) - 20, maxY = Math.max(...feet.map(p => p[1]));
    const face = outline([...feet, ...top.slice().reverse()]);
    ctx.save();
    ctx.clip(face);
    ctx.fillStyle = '#31282b';
    ctx.fillRect(minX - 1, minY, maxX - minX + 2, maxY - minY + 1);
    const uPerTile = 117;
    const edgeCoordinate = ax === 0 ? fromX : fromY;
    const parallel = ax === 0 ? fromY : fromX;
    const width = texture.naturalWidth;
    const u = ((edgeCoordinate * uPerTile + 53 * parallel) % width + width) % width;
    const cut = Math.min(uPerTile, width - u);
    const sourceHeight = texture.naturalHeight;
    const verticalOrigin = feet[0][1] - 157;
    ctx.save();
    ctx.transform(sense, 0.5 * sense, 0, 1, feet[0][0], verticalOrigin);
    ctx.drawImage(texture, u, 0, cut, sourceHeight, 0, 0, hw * cut / uPerTile, 159);
    if (cut < uPerTile) ctx.drawImage(texture, 0, 0, uPerTile - cut, sourceHeight, hw * cut / uPerTile, 0, hw * (uPerTile - cut) / uPerTile, 159);
    ctx.restore();
    const shade = ctx.createLinearGradient(0, minY, 0, maxY);
    shade.addColorStop(0, 'rgba(32,27,32,0.38)');
    shade.addColorStop(0.33, ax === 0 ? 'rgba(22,18,19,0.06)' : 'rgba(16,15,22,0.27)');
    shade.addColorStop(0.66, 'rgba(15,12,17,0.12)');
    shade.addColorStop(1, 'rgba(10,8,12,0.73)');
    ctx.fillStyle = shade;
    ctx.fillRect(minX - 1, minY, maxX - minX + 2, maxY - minY + 1);
    const fold = 0.2 + (seed(tx, ty) % 27) / 100;
    const mid = feet[0][0] + sense * hw * (0.64 + 0.13 * Math.sin(fromX * 1.7 + fromY));
    const fracture = ctx.createLinearGradient(mid - 9, 0, mid + 10, 0);
    fracture.addColorStop(0, 'rgba(20,14,15,0)');
    fracture.addColorStop(0.66, 'rgba(20,14,15,' + fold + ')');
    fracture.addColorStop(0.79, 'rgba(167,131,97,0.13)');
    fracture.addColorStop(1, 'rgba(167,131,97,0)');
    if (seed(tx, ty) % 11 === 0) {
      ctx.fillStyle = fracture;
      ctx.fillRect(mid - 9, minY, 19, maxY - minY);
    }
    ctx.restore();
    ctx.save();
    ctx.clip(outline([...top, ...crown.slice().reverse()]));
    const cap = ctx.createLinearGradient(0, minY - 14, 0, Math.max(...top.map(p => p[1])) + 1);
    cap.addColorStop(0, '#100e14'); cap.addColorStop(0.46, '#252126'); cap.addColorStop(1, '#4f4034');
    ctx.fillStyle = cap;
    ctx.fillRect(minX - 19, minY - 14, maxX - minX + 38, maxY - minY + 14);
    ctx.restore();
  }
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (axisX) slab(0, 1, 0);
  if (axisY) slab(1, 0, 1);
  if (axisX && isLitWall(map, tx, ty)) {
    const x = sx - hw / 2, y = sy + hh * 1.5 - ridge(tx + 0.5, ty + 1) * 0.29;
    const warm = ctx.createRadialGradient(x, y, 0.3, x, y, 26);
    const flicker = 0.87 + 0.13 * Math.sin(now / 190 + tx);
    warm.addColorStop(0, 'rgba(246,171,99,' + 0.56 * flicker + ')');
    warm.addColorStop(0.43, 'rgba(175,89,45,0.24)');
    warm.addColorStop(1, 'rgba(130,70,29,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(x - 26, y - 26, 52, 52);
    ctx.strokeStyle = '#d9a171'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x - 4, y + 4); ctx.lineTo(x, y);
    ctx.lineTo(x + 0.5, y - 3); ctx.lineTo(x + 4, y - 7); ctx.stroke();
  }
  ctx.restore();
}

