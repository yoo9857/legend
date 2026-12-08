import type { GameMap, MapProp } from '../sim/map.ts';
import type { EnvEye } from './env.ts';
import { ARENA_FRONT_DATA } from './arena-front-data.ts';

export { ARENA_FRONT_DATA };

type Screen = (x: number, y: number) => number;
type XY = [number,number];
type Sprite = { size: [number,number,number,number]; face: XY[] };
type Drop = { depth: number; stops: [number,string][] };
export type FrontAtlas = {
  variants: number;
  split: number | null;
  cut: [number,number,number,number,number,number];
  drop: Drop | null;
  span?: number;
  runs?: [string,number,number,boolean][];
  nearKeys?: Record<string,boolean>;
  sprites: Record<string,Sprite>;
};

const textures = new Map<string,HTMLImageElement>();
const faces = new WeakMap<Sprite,Path2D>();

function texture(url: string): HTMLImageElement | undefined {
  let img = textures.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    textures.set(url,img);
  }
  return img.naturalWidth ? img : undefined;
}

function polygon(points: readonly XY[]): Path2D {
  const p = new Path2D();
  const area=points.reduce((a,[x,y],i)=>{const [xx,yy]=points[(i+1)%points.length];return a+x*yy-xx*y;},0);
  const ordered=area<0?[...points].reverse():points;
  ordered.forEach(([x,y],i) => i === 0 ? p.moveTo(x,y) : p.lineTo(x,y));
  p.closePath();
  return p;
}

type FrontTile = {def:Sprite; raw:HTMLImageElement; x:number; y:number; depth:number};
let cornerCanvas: HTMLCanvasElement | undefined;
let cornerContext: CanvasRenderingContext2D | undefined;

export function frontWallDraw(ctx: CanvasRenderingContext2D, props: MapProp[], atlas: FrontAtlas, root: string, sx: Screen, sy: Screen, w: number, h: number, actors: EnvEye[], span = 2, bluffCanopy?: [number,number,number,number]) {
  const [rx,ry,lift,feather,alpha,steps] = atlas.cut;
  const output: {depth:number; draw:()=>void}[] = [];
  const joints: FrontTile[] = [];
  const apex = props.find(p=>p.key==='wall_front_corner_s');
  const jointVisible = apex ? sx(apex.x,apex.y) >= -span*32 && sx(apex.x,apex.y) <= w+span*32 &&
    sy(apex.x,apex.y) >= -span*16 && sy(apex.x,apex.y) <= h+span*16 : false;
  for (const p of props) {
    const def = atlas.sprites[p.key];
    const [sw,sh,ax,ay] = def.size;
    const x = sx(p.x,p.y)-ax, y = sy(p.x,p.y)-ay;
    if (x+sw < 0 || y+sh < 0 || x > w || y > h) continue;
    const raw = texture(root+p.key+'.png');
    if (!raw) continue;
    const isNear = atlas.nearKeys?.[p.key] ?? !atlas.runs;
    const depth = p.x+p.y+(atlas.runs ? (isNear ? .36 : -.74) : .65+(p.key.includes('_corner_') ? 0 : (span ?? 2)/2));
    const tile = {def,raw,x,y,depth};
    const canopy = !isNear && bluffCanopy && Math.abs(p.x-bluffCanopy[0]) <= bluffCanopy[2] && Math.abs(p.y-bluffCanopy[1]) <= bluffCanopy[3];
    if (apex && jointVisible && (p===apex || p.key.startsWith('wall_front_x') && p.x+(span ?? 2)/2===apex.x+.5 ||
      p.key.startsWith('wall_front_y') && p.y+(span ?? 2)/2===apex.y+.5)) joints.push(tile);
    else if (canopy) submit([tile],depth,true);
    else if (!isNear) output.push({depth,draw:()=>ctx.drawImage(raw,x,y,sw,sh)});
    else submit([tile],depth);
  }
  if(joints.length){
    joints.sort((a,b)=>a.depth-b.depth);
    submit(joints,joints[joints.length-1].depth);
  }
  return output;

  function submit(batch: FrontTile[],depth: number, canopy = false) {
    const bx=Math.floor(Math.min(...batch.map(t=>t.x))),by=Math.floor(Math.min(...batch.map(t=>t.y)));
    const sw=Math.ceil(Math.max(...batch.map(t=>t.x+t.def.size[0])))-bx;
    const sh=Math.ceil(Math.max(...batch.map(t=>t.y+t.def.size[1])))-by;
    const over = actors.filter(a => (canopy || a.depth < depth) && a.x+rx+feather >= bx && a.x-rx-feather <= bx+sw &&
      a.y-lift+ry+feather >= by && a.y-lift-ry-feather <= by+sh);
    const paint=(c:CanvasRenderingContext2D,ox:number,oy:number,t:FrontTile)=>c.drawImage(t.raw,t.x-ox,t.y-oy,t.def.size[0],t.def.size[1]);
    output.push({depth,draw:() => {
      if (!over.length) {for(const t of batch)paint(ctx,0,0,t);return;}
      const collected: Path2D[] = [];
      for(const t of batch){
        let face=faces.get(t.def);
        if(!face){face=polygon(t.def.face);faces.set(t.def,face);}
        const local=new Path2D();
        local.addPath(face,new DOMMatrix().translate(t.x-bx,t.y-by));
        collected.push(local);
      }
      const bounds = new Path2D();
      bounds.rect(0,0,sw,sh);
      const drawSingle=()=>{for(const t of batch)paint(ctx,bx,by,t);};
      let draw=drawSingle;
      if(batch.length>1){
        if(!cornerCanvas){
          cornerCanvas=document.createElement('canvas');
          cornerContext=cornerCanvas.getContext('2d')??undefined;
        }
        if(cornerContext){
          if(cornerCanvas.width<sw||cornerCanvas.height<sh){
            cornerCanvas.width=Math.max(cornerCanvas.width,sw);
            cornerCanvas.height=Math.max(cornerCanvas.height,sh);
          }
          cornerContext.clearRect(0,0,sw,sh);
          for(const t of batch)paint(cornerContext,bx,by,t);
          const canvas=cornerCanvas;
          draw=()=>ctx.drawImage(canvas,0,0,sw,sh,0,0,sw,sh);
        }
      }
      const add = (path: Path2D, a: EnvEye, padding: number) => {
        const x = a.x-bx,y = a.y-lift-by;
        path.moveTo(x+rx+padding,y);
        path.ellipse(x,y,rx+padding,ry+padding,0,0,Math.PI*2);
      };
      const hull = (padding: number) => {
        const union = new Path2D();
        for (const a of over) add(union,a,padding);
        return union;
      };
      const exclude = (padding: number) => {
        for (const a of over) {
          const region = new Path2D(bounds);
          add(region,a,padding);
          ctx.clip(region,'evenodd');
        }
      };
      ctx.save();
      ctx.translate(bx,by);
      ctx.save();
      const union = new Path2D();
      for(const face of collected){
        const trim=new Path2D(bounds);
        trim.addPath(face);
        ctx.clip(trim,'evenodd');
        union.addPath(face);
      }
      draw();
      ctx.restore();
      ctx.clip(union);
      for(let i=steps+1;i>=0;i--){
        ctx.save();
        if(i<=steps)ctx.clip(hull(feather*i/steps));
        if(i>0)exclude(feather*(i-1)/steps);
        ctx.globalAlpha=alpha+(1-alpha)*i/(steps+1);
        draw();
        ctx.restore();
      }
      ctx.restore();
    }});
  }
}


export function drawFrontDrop(ctx: CanvasRenderingContext2D, sx: Screen, sy: Screen, w: number, h: number, map: GameMap, art: FrontAtlas): void {
  if (!art.drop) return;
  const { depth, stops } = art.drop;
  for(let axis=0;axis<2;axis++){
    const end = axis === 0 ? map.w : map.h;
    const length = axis === 0 ? map.h : map.w;
    const pos = (along: number, cross: number): XY => axis === 0 ? [sx(cross,along),sy(cross,along)] : [sx(along,cross),sy(along,cross)];
    const quad = [pos(0,end),pos(length,end),pos(length+depth,end+depth),pos(0,end+depth)];
    if (quad.every(([x]) => x<0) || quad.every(([x])=>x>w) || quad.every(([,y])=>y<0) || quad.every(([,y])=>y>h))continue;
    const [x,y] = quad[0], dx=quad[1][0]-x, dy=quad[1][1]-y;
    const [u,v]=pos(0,end+depth), take=((u-x)*dx+(v-y)*dy)/(dx*dx+dy*dy);
    const ramp=ctx.createLinearGradient(x,y,u-take*dx,v-take*dy);
    for(const [at,color] of stops)ramp.addColorStop(at,color);
    ctx.fillStyle=ramp;
    ctx.fill(polygon(quad));
  }
}
