import { STAGE_FLOOR } from '../data/saga.ts';
import type { GameMap, MapProp } from '../sim/map.ts';
import { ARENA_ATLASES, type ArenaAtlas } from './arena-atlas.ts';
import { ARENA_ART_SETTINGS } from './arena-art-data.ts';
import { drawEnvGround, envSprites, type EnvLighting, type EnvEye } from './env.ts';
import { ISO_H, ISO_W, TILE } from './sprites.ts';
import { ARENA_CONTINUOUS_DATA } from './arena-continuous-data.ts';
import { ARENA_FRONT_DATA, drawFrontDrop, frontWallDraw, type FrontAtlas } from './arena-front.ts';

type Point = { x: number; y: number };
type Screen = (x: number, y: number) => number;
type Cluster = ['spawn' | 'reserve' | 'fixed', number, number, [string, number, number][], number, string[]];
export type ArenaSettings = {
  kit: string;
  environment: string;
  darkness: number;
  playerRadius: number;
  ambient: string;
  playerColor: string;
  fireColor: string;
  fireRadius: number;
  density: number;
  obstacles: string[];
  clusters: Cluster[];
};
type Arena = { settings: ArenaSettings; atlas: ArenaAtlas; root: string; front?: FrontAtlas; whole?: FrontAtlas };
type Layout = { props: MapProp[]; frontProps: MapProp[]; groundProps: MapProp[]; fires: MapProp[]; obstacles: Point[]; bakedCasters: Set<MapProp> };

const arenaByStage = new Map<number, Arena>();
export function arenaArt(map: GameMap, floor: number): Arena | undefined {
  if (!map.arena) return;
  const stage = floor - STAGE_FLOOR;
  const cached = arenaByStage.get(stage);
  if (cached) return cached;
  const settings = ARENA_ART_SETTINGS[stage];
  if (!settings || !ARENA_ATLASES[settings.kit]) return;
  const whole = ARENA_CONTINUOUS_DATA[settings.kit];
  const front = whole ? undefined : ARENA_FRONT_DATA[settings.kit];
  const source = ARENA_ATLASES[settings.kit];
  const atlas = front && !source.ARENA_ROUND2?.overhang ? {...source,ARENA_ROUND2:{...source.ARENA_ROUND2,overhang:[]}} : source;
  const arena = {settings,atlas,root:'/assets/env/'+settings.kit+'_',front,whole};
  arenaByStage.set(stage,arena);
  return arena;
}

const arenaCache = new WeakMap<GameMap, Layout>();
const variation = (x: number, y: number) => (Math.imul(x + 131, 0x9e3779b1) ^ Math.imul(y + 67, 0x85ebca6b)) >>> 0;

function arenaLayout(map: GameMap, arena: Arena): Layout {
  const cached = arenaCache.get(map);
  if (cached) return cached;
  const { ARENA_SPRITES, CLIFF_SPAN, CLIFF_VARIANTS } = arena.atlas;
  const props: MapProp[] = [];
  const frontProps: MapProp[] = [];
  const fires: MapProp[] = (arena.atlas.ARENA_ROUND2?.embeddedLights ?? []).map(([key,x,y]) => ({key,x,y}));
  const obstacles: Point[] = [];
  const bakedCasters = new Set<MapProp>();
  const add = (key: string, x: number, y: number, isBaked = false) => {
    if (ARENA_SPRITES[key]?.[4] && map.tiles[Math.floor(y) * map.w + Math.floor(x)] !== 0) return;
    const prop = { key, x, y };
    props.push(prop);
    if (isBaked) bakedCasters.add(prop);
    if (key === 'brazier' || arena.atlas.ARENA_ROUND2?.lightKeys?.includes(key)) fires.push(prop);
  };
  if (!arena.whole?.runs) for (const axis of ['x', 'y']) {
    const alongX = axis === 'x';
    const length = alongX ? map.w : map.h;
    for (const near of [false, true]) {
      if (near && arena.front) continue;
      const edge = near ? (alongX ? map.h : map.w) - .5 : .5;
      let last = -1;
      for (let i = 0; i < length; i += CLIFF_SPAN) {
        const mid = i + CLIFF_SPAN / 2;
        const hash = variation(mid + (alongX ? 0 : 91), edge * 2);
        let k = (hash >>> 10) % CLIFF_VARIANTS;
        const bisect = arena.atlas.ARENA_ROUND2?.splitWall;
        const count = bisect === undefined ? CLIFF_VARIANTS : CLIFF_VARIANTS/2;
        const offset = bisect === undefined || (alongX ? mid : edge) < bisect ? 0 : count;
        k = k % count + offset;
        if (k === last) k = (k - offset + 1 + hash % (count - 1)) % count + offset;
        last = k;
        if (!near && arena.atlas.ARENA_ROUND2?.wallFeature?.some(([side,at]) => side === axis && Math.abs(mid-at) < CLIFF_SPAN/2)) continue;
        add('wall_' + (near ? 'low_' : '') + axis + k, alongX ? mid : edge, alongX ? edge : mid);
      }
    }
  }
  if (!arena.whole?.runs) for (const x of [.5, map.w - .5]) for (const y of [.5, map.h - .5]) {
    if (x + y === 1 || !arena.front) add('wall_corner_' + (x + y === 1 ? 'inner' : 'outer'), x, y);
  }
  for (const [key,x,y] of arena.whole?.runs ?? []) frontProps.push({key,x,y});
  const front = arena.front;
  if (front) {
    const append = (key: string, x: number, y: number) => {
      if (front.sprites[key] && map.tiles[Math.floor(y)*map.w+Math.floor(x)] === 0) frontProps.push({key,x,y});
    };
    for (const axis of ['x','y'] as const) {
      const alongX = axis === 'x';
      const length = alongX ? map.w : map.h;
      const fixed = (alongX ? map.h : map.w) - .5;
      let last = -1;
      for (let i = 0; i < length; i += CLIFF_SPAN) {
        const mid = i + CLIFF_SPAN/2;
        const group = front.split !== null && (alongX ? mid : fixed) >= front.split ? front.variants : 0;
        const hash = variation(mid + (alongX ? 17 : 91),fixed*2);
        let k = group + (hash >>> 10) % front.variants;
        if (k === last) k = group + (k-group+1+hash%(front.variants-1))%front.variants;
        last = k;
        append('wall_front_'+axis+k,alongX?mid:fixed,alongX?fixed:mid);
      }
    }
    append('wall_front_corner_e',map.w-.5,.5);
    append('wall_front_corner_s',map.w-.5,map.h-.5);
    append('wall_front_corner_w',.5,map.h-.5);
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
  const lay = (cluster: Cluster) => {
    const [mode,x,y,parts,radius,flat] = cluster;
    const p = mode === 'fixed'
      ? { x:x < 0 ? map.w+x : x, y:y < 0 ? map.h+y : y }
      : reserve(mode === 'spawn' ? map.spawn.x+x : x,mode === 'spawn' ? map.spawn.y+y : y);
    if (!p) return;
    for (const [key,dx,dy] of parts) add(key,p.x+dx,p.y+dy,mode === 'fixed' && !!arena.atlas.ARENA_ROUND2?.bakedShadows);
    if (flat.length) scatter(p,flat,radius);
  };
  for (const cluster of arena.settings.clusters) if (cluster[0] !== 'fixed') lay(cluster);
  const filler = arena.settings.obstacles;
  for (const p of obstacles) {
    if (taken.has(p) || !filler.length) continue;
    const k = variation(p.x*2,p.y*2) >>> 12;
    const form = k % 100 < arena.settings.density*100 ? k % filler.length : filler.length - 1;
    add(filler[form],p.x,p.y);
  }
  for (const cluster of arena.settings.clusters) if (cluster[0] === 'fixed') lay(cluster);
  const groundProps: MapProp[] = [];
  const detail = arena.atlas.ARENA_ROUND2;
  if (detail?.flat?.length && detail.flatStride) {
    const flat = detail.flat.filter(key => ARENA_SPRITES[key]?.[4] === 0);
    const seeds: { rank: number; noise: number; x: number; y: number }[] = [];
    let walkable = 0;
    for (let y = 1; y < map.h - 1; y++) for (let x = 1; x < map.w - 1; x++) {
      if (!map.tiles[y * map.w + x]) continue;
      walkable++;
      const v = variation(x,y);
      const centre = Math.hypot(x+.5-map.spawn.x,y+.5-map.spawn.y);
      const shore = Math.min(x,y,map.w-1-x,map.h-1-y);
      const density = Math.sin(x*.37+Math.cos(y*.20)*2.3)*.21+Math.cos(y*.42)*.17;
      const rank = (v >>> 12) / 1048576 + density + Math.max(0,1-shore/14)*.23 - Math.max(0,1-centre/7)*.56;
      seeds.push({rank,noise:v,x,y});
    }
    if (flat.length) for (const p of seeds.sort((a,b) => b.rank-a.rank).slice(0, Math.ceil(walkable/detail.flatStride))) {
      groundProps.push({key:flat[(p.noise >>> 5) % flat.length],x:p.x+.18+(p.noise % 64)/100,y:p.y+.18+((p.noise >>> 7) % 64)/100});
    }
  }
  const layout = { props, frontProps, groundProps, fires, obstacles, bakedCasters };
  arenaCache.set(map,layout);
  return layout;
}

export function arenaArtCounts(map: GameMap, floor: number) {
  const arena=arenaArt(map,floor);
  if (!arena) return;
  const {props,groundProps}=arenaLayout(map,arena);
  const floorProps=props.filter(p => arena.atlas.ARENA_SPRITES[p.key]?.[4] === 0);
  return {scatter:groundProps.length,flat:floorProps.length+groundProps.length,
    flatKinds:new Set([...floorProps,...groundProps].map(p => p.key)).size,placed:props.length+groundProps.length};
}

const contacts = new Map<string, HTMLImageElement>();
let castShadow: HTMLCanvasElement | undefined;

function outdoorShadows(ctx: CanvasRenderingContext2D, sx: Screen, sy: Screen, w: number, h: number, layout: Layout, arena: Arena): void {
  if (!castShadow) {
    castShadow = document.createElement('canvas');
    castShadow.width = 140;
    castShadow.height = 54;
    const paint = castShadow.getContext('2d');
    if (!paint) return;
    paint.scale(2.6,1);
    const g = paint.createRadialGradient(19,27,2,26,27,26);
    g.addColorStop(0,'rgba(26,25,19,.36)');
    g.addColorStop(.58,'rgba(26,25,19,.19)');
    g.addColorStop(1,'rgba(26,25,19,0)');
    paint.fillStyle=g;
    paint.fillRect(0,0,54,54);
  }
  for (const p of layout.props) {
    const meta = arena.atlas.ARENA_SPRITES[p.key];
    if (!meta?.[4] || p.key.startsWith('wall_') || layout.bakedCasters.has(p)) continue;
    const x = sx(p.x,p.y), y = sy(p.x,p.y);
    const cast = arena.atlas.ARENA_ROUND2?.shadow;
    const span = Math.min(cast ? 360 : 156,Math.max(42,meta[3]*(cast?.[2] ?? 1.38)));
    if (x > -span && x < w+span && y > -span && y < h+span) {
      if (!cast) ctx.drawImage(castShadow,x-span*.22,y-12,span,30);
      else {
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(Math.atan2(cast[1],cast[0]));
        ctx.drawImage(castShadow,-span*.22,-15,span,30);
        ctx.restore();
      }
    }
  }
}
export function drawArenaGround(ctx: CanvasRenderingContext2D, sx: Screen, sy: Screen, w: number, h: number, map: GameMap, arena: Arena): void {
  drawEnvGround(ctx, sx(0,0), sy(0,0), w,h,arena.root,arena.atlas.ARENA_GROUND);
  if (arena.front) drawFrontDrop(ctx,sx,sy,w,h,map,arena.front);
  let contact = contacts.get(arena.root);
  if (!contact) {
    contact = new Image();
    contact.src = arena.root + 'contact.png';
    contacts.set(arena.root,contact);
  }
  if (!contact.naturalWidth) return;
  const layout = arenaLayout(map,arena);
  if (arena.settings.environment === 'outdoor') outdoorShadows(ctx,sx,sy,w,h,layout,arena);
  if (layout.groundProps.length) for (const detail of envSprites(ctx,{ props:layout.groundProps },sx,sy,w,h,undefined,arena.atlas.ARENA_SPRITES,arena.root).under) detail.draw();
  for (const p of layout.obstacles) {
    const x = sx(p.x,p.y), y = sy(p.x,p.y);
    if (x > -ISO_W && x < w+ISO_W && y > -ISO_H && y < h+ISO_H) ctx.drawImage(contact,x-ISO_W,y-ISO_H);
  }
}

export function arenaSprites(ctx: CanvasRenderingContext2D, map: GameMap, arena: Arena, sx: Screen, sy: Screen, w: number, h: number, me: EnvEye | undefined, now: number, occupants?: EnvEye[]) {
  const layout = arenaLayout(map,arena);
  for (const fire of layout.fires) {
    if (!fire.key.startsWith('brazier')) continue;
    const frame = (Math.floor(now / 100) + variation(fire.x * 2,fire.y * 2)) % 8;
    const animated = 'brazier' + (frame || '');
    fire.key = arena.atlas.ARENA_SPRITES[animated] ? animated : 'brazier';
  }
  const sprites=envSprites(ctx, layout, sx, sy, w, h, me, arena.atlas.ARENA_SPRITES, arena.root, true, lighting, arena.atlas.ARENA_ROUND2?.overhang && occupants ? {keys:arena.atlas.ARENA_ROUND2.overhang,occupants} : undefined);
  if(arena.whole) sprites.sorted.push(...frontWallDraw(ctx,layout.frontProps,arena.whole,arena.root,sx,sy,w,h,occupants ?? (me ? [me] : []),arena.whole.span,arena.atlas.ARENA_ROUND2?.bluffCanopy));
  if(arena.front) sprites.sorted.push(...frontWallDraw(ctx,layout.frontProps,arena.front,arena.root,sx,sy,w,h,occupants ?? (me ? [me] : []),arena.atlas.CLIFF_SPAN));
  const smoke=arena.atlas.ARENA_ROUND2?.smoke;
  if (smoke) for (const [key,dx,dy,height] of smoke) {
    for (const p of layout.props) {
      if (p.key!==key) continue;
      const x=sx(p.x+dx,p.y+dy), y=sy(p.x+dx,p.y+dy)-height*ISO_W*.60;
      if(x < -80 || x > w+80 || y < -80 || y > h+80) continue;
      sprites.sorted.push({depth:p.x+p.y+.04,draw:()=>{
        for(let j=0;j<8;j++){
          const t=(now/4200+j/8)%1;
          const rx=x+27*t+4*Math.sin(j+t*8), ry=y-49*t;
          shine(ctx,rx,ry,4.6+t*12,'rgba(194,186,160,'+(.20*(1-t))+')','transparent');
        }
      }});
    }
  }
  return sprites;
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

function mineralGlow(ctx: CanvasRenderingContext2D, arena: Arena, sx: Screen, sy: Screen, w: number, h: number, now: number): void {
  const glow = arena.atlas.ARENA_GLOW;
  const pulse = arena.atlas.ARENA_ROUND2?.pulse;
  if (!glow || !pulse) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = pulse[2]*(1.2+.75*Math.sin(now/pulse[1]));
  drawEnvGround(ctx,sx(0,0),sy(0,0),w,h,arena.root,glow,'glow');
  ctx.restore();
}

export function arenaLight(ctx: CanvasRenderingContext2D, map: GameMap, arena: Arena, sx: Screen, sy: Screen, w: number, h: number, players: Point[], now: number): void {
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
    mineralGlow(ctx,arena,sx,sy,w,h,now);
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
  mask.fillStyle = 'rgba(' + (arena.atlas.ARENA_ROUND2?.ambient ?? arena.settings.ambient) + ',' + arena.settings.darkness + ')';
  mask.fillRect(0,0,w,h);
  const lightRadius = ISO_W * arena.settings.playerRadius;
  for (const p of lightRadius > 0 ? players : []) {
    const x = sx(p.x,p.y), y = sy(p.x,p.y)-TILE*.36;
    mask.globalCompositeOperation = 'destination-out';
    shine(mask,x,y,lightRadius,'rgba(0,0,0,.97)','transparent',.18);
    mask.globalCompositeOperation = 'source-over';
    shine(mask,x,y,lightRadius,'rgba(' + arena.settings.playerColor + ',.09)','transparent');
  }
  for (const f of arenaLayout(map,arena).fires) {
    const x = sx(f.x,f.y), y = sy(f.x,f.y)-TILE;
    const phase = variation(f.x*2,f.y*2) % 71;
    const pulse = arena.atlas.ARENA_ROUND2?.pulse;
    const flicker = pulse ? .82+.18*Math.sin(now/pulse[1]+phase*.085) : .94+.05*Math.sin(now/77+phase)+.035*Math.sin(now/41-phase);
    const r = ISO_W*arena.settings.fireRadius*flicker;
    if (r <= 0 || x < -r || x > w+r || y < -r || y > h+r) continue;
    mask.globalCompositeOperation = 'destination-out';
    shine(mask,x,y,r,'rgba(0,0,0,.99)','transparent',.12);
    mask.globalCompositeOperation = 'source-over';
    shine(mask,x,y,r,'rgba(' + (arena.atlas.ARENA_ROUND2?.lightTints?.[f.key] ?? pulse?.[0] ?? arena.settings.fireColor) + ','+((pulse?.[2] ?? .32)*flicker)+')','transparent');
  }
  ctx.drawImage(shade,0,0,w,h);
  mineralGlow(ctx,arena,sx,sy,w,h,now);
}

const mistTextures = new Map<string, HTMLCanvasElement>();
function daleMist(ctx: CanvasRenderingContext2D, w: number, h: number, now: number, tint: string, [count, opacity, span, velocity]: [number,number,number,number]): void {
  let texture=mistTextures.get(tint);
  if (!texture) {
    texture=document.createElement('canvas');
    texture.width=64;
    texture.height=32;
    const paint=texture.getContext('2d');
    if (!paint) return;
    const g=paint.createRadialGradient(32,16,1,32,16,15);
    g.addColorStop(0,'rgba('+tint+',.9)');
    g.addColorStop(.55,'rgba('+tint+',.25)');
    g.addColorStop(1,'rgba('+tint+',0)');
    paint.fillStyle=g;
    paint.fillRect(0,0,64,32);
    mistTextures.set(tint,texture);
  }
  ctx.globalAlpha=opacity;
  for(let i=0;i<count;i++){
    const v=variation(i,59);
    const reach=span*(.65+(v%11)*.12);
    const x=((v%(w+reach)+now*velocity*(.78+(v%8)*.07))%(w+reach))-reach;
    const y=h*(.39+(v%34)*.011)+Math.sin(now*.00051+i)*9;
    ctx.drawImage(texture,x,y,reach,reach*.15);
  }
  ctx.globalAlpha=1;
}

export function arenaAir(ctx: CanvasRenderingContext2D, arena: Arena, w: number, h: number, now: number): void {
  const air = arena.atlas.ARENA_ROUND2?.air ?? arena.atlas.ARENA_AIR;
  const tint = arena.atlas.ARENA_ROUND2?.airTint;
  if (air === 'snow') {
    ctx.fillStyle = 'rgba(221,235,244,.45)';
    for (let i = 0; i < (arena.atlas.ARENA_ROUND2?.snowFlakes ?? 45); i++) {
      const v = variation(i,17);
      const x = ((v % w) + now*(.011+(v%7)*.004)) % w;
      const y = (((v >>> 12) % h) + now*(.025+(v%5)*.007)) % h;
      ctx.fillRect(x,y,1+(v%5)*.37,1+(v%3)*.27);
    }
    if (arena.atlas.ARENA_ROUND2?.spindrift) {
      ctx.fillStyle = 'rgba('+(tint??'238,244,242')+',.26)';
      for(let i=0;i<23;i++){
        const v=variation(i,27);
        const x=((v%w)+now*(.033+(v%7)*.006))%w;
        const y=h*(.61+(v%37)*.009)+Math.sin(now*.003+v)*5;
        ctx.fillRect(x,y,3+v%8,.66);
      }
    }
  } else if (air === 'embers' || air === 'motes') {
    ctx.fillStyle = 'rgba(' + (tint ?? '224,166,103') + ',.30)';
    for (let i=0;i<26;i++) {
      const v=variation(i,31);
      const x=((v%w)+now*.014+Math.sin(now*.001+v)*17)%w;
      const y=((v>>>12)%h+(h-(now*(.014+v%4*.004))%h))%h;
      ctx.fillRect(x,y,1+(v%4)*.37,1+(v%3)*.31);
    }
  } else if (air === 'dust') {
    const veil = ctx.createLinearGradient(0,0,0,h);
    veil.addColorStop(0,'rgba('+(tint??'158,149,132')+',.19)');
    veil.addColorStop(.72,'rgba('+(tint??'158,149,132')+',.03)');
    veil.addColorStop(1,'transparent');
    ctx.fillStyle=veil;
    ctx.fillRect(0,0,w,h);
    ctx.fillStyle='rgba('+(tint??'158,149,132')+',.25)';
    for(let i=0;i<19;i++){
      const v=variation(i,49);
      ctx.fillRect((v%w+now*.019)%w,((v>>>10)%h+Math.sin(now*.003+v)*9)%h,1+v%2,1);
    }
  } else if (air === 'mist') {
    const mist = ctx.createLinearGradient(0,0,0,h);
    mist.addColorStop(0,'rgba('+(tint??'196,213,205')+',.105)');
    mist.addColorStop(.36,'rgba('+(tint??'196,213,205')+',.034)');
    const band = arena.atlas.ARENA_ROUND2?.mistBand;
    if (band) {
      mist.addColorStop(band[0],'rgba('+(tint??'196,213,205')+',.04)');
      mist.addColorStop((band[0]+band[1])*.5,'rgba('+(tint??'196,213,205')+','+band[2]+')');
      mist.addColorStop(band[1],'rgba('+(tint??'196,213,205')+',.04)');
    }
    mist.addColorStop(1,'rgba(196,213,205,0)');
    ctx.fillStyle=mist;
    ctx.fillRect(0,0,w,h);
    const wisps=arena.atlas.ARENA_ROUND2?.wisps;
    if(wisps)daleMist(ctx,w,h,now,tint??'196,213,205',wisps);
  }
}
