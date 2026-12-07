import { STAGE_FLOOR } from '../data/saga.ts';
import type { GameMap, MapProp } from '../sim/map.ts';
import { CAVE_GROUND, CAVE_SPRITES, CLIFF_SPAN, CLIFF_VARIANTS } from './cave7-assets.ts';
import { drawEnvGround, envSprites, type EnvLighting } from './env.ts';
import { ISO_H, ISO_W, TILE } from './sprites.ts';

const artRoot = '/assets/env/cave7_';
export const hasCave = (map: GameMap, floor: number) => map.arena === true && floor === STAGE_FLOOR + 7;
type Point = { x: number; y: number };
type Screen = (x: number, y: number) => number;
type Cave = { props: MapProp[]; fires: MapProp[]; obstacles: Point[] };
const caveCache = new WeakMap<GameMap, Cave>();
const variation = (x: number, y: number) => (Math.imul(x + 131, 0x9e3779b1) ^ Math.imul(y + 67, 0x85ebca6b)) >>> 0;

function caveLayout(map: GameMap): Cave {
  const cached = caveCache.get(map);
  if (cached) return cached;
  const props: MapProp[] = [];
  const fires: MapProp[] = [];
  const obstacles: Point[] = [];
  const add = (key: string, x: number, y: number) => {
    if (CAVE_SPRITES[key]?.[4] && map.tiles[Math.floor(y) * map.w + Math.floor(x)] !== 0) return;
    const prop = { key, x, y };
    props.push(prop);
    if (key === 'brazier') fires.push(prop);
  };
  for (const axis of ['x', 'y']) {
    const alongX = axis === 'x';
    const length = alongX ? map.w : map.h;
    for (const near of [false, true]) {
      const edge = near ? (alongX ? map.h : map.w) - .5 : .5;
      let last = -1;
      for (let i = 0; i < length; i += CLIFF_SPAN) {
        const mid = i + CLIFF_SPAN / 2;
        const hash = variation(mid + (alongX ? 0 : 91), edge * 2);
        let k = (hash >>> 10) % CLIFF_VARIANTS;
        if (k === last) k = (k + 1 + hash % (CLIFF_VARIANTS - 1)) % CLIFF_VARIANTS;
        last = k;
        add('wall_' + (near ? 'low_' : '') + axis + k, alongX ? mid : edge, alongX ? edge : mid);
      }
    }
  }
  for (const x of [.5, map.w - .5]) for (const y of [.5, map.h - .5]) {
    add('wall_corner_' + (x + y === 1 ? 'inner' : 'outer'), x, y);
  }
  for (let y = 1; y < map.h - 1; y++) for (let x = 1; x < map.w - 1; x++) {
    if (map.tiles[y * map.w + x] === 0) obstacles.push({ x: x + .5, y: y + .5 });
  }
  const taken = new Set<Point>();
  const reserve = (x: number, y: number) => {
    const available = obstacles.filter(p => !taken.has(p));
    const p = available.sort((a,b) => Math.hypot(a.x-x,a.y-y) - Math.hypot(b.x-x,b.y-y))[0];
    if (p) taken.add(p);
    return p;
  };
  const scatter = (p: Point, keys: string[], radius: number) => {
    keys.forEach((key, i) => {
      const a = i * 2.4 + .7;
      const x = p.x + Math.cos(a) * radius;
      const y = p.y + Math.sin(a) * radius;
      if (map.tiles[Math.floor(y) * map.w + Math.floor(x)] === 1) add(key, x, y);
    });
  };
  const shrine = reserve(map.spawn.x + 5, map.spawn.y + 9);
  if (shrine) {
    add('altar', shrine.x - .23, shrine.y + .17);
    add('brazier', shrine.x + .29, shrine.y - .30);
    scatter(shrine, ['skull', 'rubble0', 'bones', 'ribs'], 1.31);
  }
  const grove = reserve(map.spawn.x, map.spawn.y - 7);
  if (grove) {
    add('spur3', grove.x - .25, grove.y + .24);
    add('brazier', grove.x + .28, grove.y - .27);
    scatter(grove, ['rubble0','rubble1','bones'], 1.25);
  }
  for (const [x,y,key,flat] of [[5,6,'ruin','rubble1'],[9,25,'rope','rubble0'],[52,54,'cairn','ribs']] as const) {
    const p = reserve(x,y);
    if (!p) continue;
    add(key,p.x,p.y);
    scatter(p,[flat,key === 'cairn' ? 'skull' : 'rubble0',flat,'bones'],1.4);
  }
  for (const p of obstacles) {
    if (taken.has(p)) continue;
    const k = variation(p.x * 2,p.y * 2) >>> 12;
    add('spur' + k % 4,p.x,p.y);
  }
  for (const [x,y] of [[30.5,.5],[34.5,.5],[31.5,map.h-.5],[.5,24.5]]) add('brazier',x,y);
  add('rope',32.5,.5);
  add('cairn',29.5,.5);
  scatter({x:32,y:2},['rubble1','bones','rubble0'],.85);
  const cave = { props, fires, obstacles };
  caveCache.set(map,cave);
  return cave;
}

let contact: HTMLImageElement | undefined;
export function drawCaveGround(ctx: CanvasRenderingContext2D, sx: Screen, sy: Screen, w: number, h: number, map: GameMap): void {
  drawEnvGround(ctx, sx(0,0), sy(0,0), w,h,artRoot,CAVE_GROUND);
  if (!contact) {
    contact = new Image();
    contact.src = artRoot + 'contact.png';
  }
  if (!contact.naturalWidth) return;
  for (const p of caveLayout(map).obstacles) {
    const x = sx(p.x,p.y), y = sy(p.x,p.y);
    if (x > -ISO_W && x < w+ISO_W && y > -ISO_H && y < h+ISO_H) ctx.drawImage(contact,x-ISO_W,y-ISO_H);
  }
}

export function caveSprites(ctx: CanvasRenderingContext2D, map: GameMap, sx: Screen, sy: Screen, w: number, h: number, me: { x: number; y: number; depth: number } | undefined, now: number) {
  const layout = caveLayout(map);
  for (const fire of layout.fires) {
    const frame = (Math.floor(now / 100) + variation(fire.x * 2,fire.y * 2)) % 8;
    fire.key = 'brazier' + (frame || '');
  }
  return envSprites(ctx, layout, sx, sy, w, h, me, CAVE_SPRITES, artRoot, true, lighting);
}

let lighting: EnvLighting | undefined;
let lastLight = '';
let lastMap: GameMap | undefined;
let shade: HTMLCanvasElement | undefined;
let maskContext: CanvasRenderingContext2D | undefined;
function shine(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, inner: string, outer: string, offset = 0): void {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(1,.70);
  const gradient = ctx.createRadialGradient(0,0,radius*offset,0,0,radius);
  gradient.addColorStop(0,inner);
  gradient.addColorStop(1,outer);
  ctx.fillStyle = gradient;
  ctx.fillRect(-radius,-radius,radius*2,radius*2);
  ctx.restore();
}

export function caveLight(ctx: CanvasRenderingContext2D, map: GameMap, sx: Screen, sy: Screen, w: number, h: number, players: Point[], now: number): void {
  if (!shade) {
    shade = document.createElement('canvas');
    maskContext = shade.getContext('2d') ?? undefined;
    lighting = { canvas: shade, revision: 0 };
  }
  const mask = maskContext;
  if (!mask || !lighting) return;
  const key = [Math.floor(now / 65), w, h, sx(0,0) >> 3, sy(0,0) >> 3, ...players.flatMap(p => [sx(p.x,p.y) >> 4, sy(p.x,p.y) >> 4])].join(',');
  if (lastMap === map && key === lastLight) {
    ctx.drawImage(shade,0,0,w,h);
    return;
  }
  lastMap = map;
  lastLight = key;
  lighting.revision++;
  if (shade.width !== Math.ceil(w/4) || shade.height !== Math.ceil(h/4)) {
    shade.width = Math.ceil(w/4);
    shade.height = Math.ceil(h/4);
  }
  mask.setTransform(shade.width/w,0,0,shade.height/h,0,0);
  mask.clearRect(0,0,w,h);
  mask.fillStyle = 'rgba(7,13,25,.82)';
  mask.fillRect(0,0,w,h);
  const lightRadius = ISO_W * 4.5;
  for (const p of players) {
    const x = sx(p.x,p.y), y = sy(p.x,p.y)-TILE*.36;
    mask.globalCompositeOperation = 'destination-out';
    shine(mask,x,y,lightRadius,'rgba(0,0,0,.97)','transparent',.18);
    mask.globalCompositeOperation = 'source-over';
    shine(mask,x,y,lightRadius,'rgba(255,193,114,.09)','transparent');
  }
  for (const f of caveLayout(map).fires) {
    const x = sx(f.x,f.y), y = sy(f.x,f.y)-TILE;
    const phase = variation(f.x*2,f.y*2) % 71;
    const flicker = .94+.05*Math.sin(now/77+phase)+.035*Math.sin(now/41-phase);
    const r = ISO_W*3.4*flicker;
    if (x < -r || x > w+r || y < -r || y > h+r) continue;
    mask.globalCompositeOperation = 'destination-out';
    shine(mask,x,y,r,'rgba(0,0,0,.99)','transparent',.12);
    mask.globalCompositeOperation = 'source-over';
    shine(mask,x,y,r,'rgba(255,144,60,'+(.32*flicker)+')','transparent');
  }
  ctx.drawImage(shade,0,0,w,h);
}
