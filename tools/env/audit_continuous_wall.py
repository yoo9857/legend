import argparse
import json
import math
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, sobel

ap=argparse.ArgumentParser()
ap.add_argument('stage',type=int)
ap.add_argument('--raw',type=Path,required=True)
ap.add_argument('--proof',type=Path,required=True)
ap.add_argument('--points',type=Path)
args=ap.parse_args()
root=Path(__file__).resolve().parents[2]
raw=args.raw
proof=args.proof
build=json.loads((raw/'walls.json').read_text(encoding='utf-8'))
counts=json.loads((raw/'audit.json').read_text(encoding='utf-8'))
env=root/'public/assets/env'
kit=build['kit']
width,height=build['width'],build['height']
g=json.loads(re.search(r'ARENA_GROUND = (.*);',(root/'src/client/arena-atlases'/f'{kit}.ts').read_text(encoding='utf-8'))[1])
stage=args.stage
def shot(name):
    path=list(proof.glob(f'{stage}편-*-{name}.png'))
    if len(path)!=1:raise ValueError(path)
    return Image.open(path[0]).convert('RGB')
def crop(pic,box,name):
    pic=pic.crop(box)
    pic.save(proof/f'{stage}편-{name}.png',optimize=True)
    return pic
door=shot('랜드마크')
crop(door,(390,126,1190,576),'근접-문')
wall=shot('원경')
box=(363,95,1163,545)
plain=crop(wall,box,'근접-벽면')
if args.points:
    text=args.points.read_text(encoding='utf-8',errors='replace')
    points=re.findall(r"floor:\s*\d+,\s*x:\s*([-\d.]+),\s*y:\s*([-\d.]+)",text)
    wx,wy=map(float,points[2]) if len(points)>2 else (24.5,2.15)
else:
    wx,wy=24.5,2.15
sx=800-(wx-wy)*width/2
sy=450-(wx+wy)*height/2
draw=ImageDraw.Draw(plain)
for j in counts['0']['joins']:
    x,y=round(sx+j['x'])-box[0],round(sy+j['y'])-box[1]
    if 0<=x<plain.width and 0<=y<plain.height:
        draw.line((x,y-10,x,y+6),fill=(221,55,56),width=2)
plain.save(proof/f'{stage}편-이음매.png',optimize=True)
corner=Image.open(proof/f'{stage}편-코너-원본.png').convert('RGB')
crop(corner,(400,310,1200,760),'근접-아래모서리')

def gray(pic):
    return np.asarray(pic,dtype=float)@np.array([.2126,.7152,.0722])
def tissue(pic):
    g=gaussian_filter(gray(pic),2)
    gx,gy=sobel(g,axis=1),sobel(g,axis=0)
    a,b,c=(gaussian_filter(x,12) for x in (gx*gx,gy*gy,gx*gy))
    return round(float(np.median(np.hypot(a-b,2*c)/np.maximum(a+b,1e-8))),4)
def natural(x,y,w,h):
    out=Image.new('RGB',(w,h))
    c=g['chunk']
    for i in range(x//c,(x+w-1)//c+1):
        for j in range(y//c,(y+h-1)//c+1):
            src=env/f'{kit}_ground_{i}_{j}.jpg'
            if not src.is_file():raise FileNotFoundError(src)
            with Image.open(src) as pic:out.paste(pic,(i*c-x,j*c-y))
    return out
def ground_at(x,y):
    sx=round(g['ox']+(x-y)*width/2)
    sy=round(g['oy']+(x+y)*height/2)
    return float(np.median(gray(natural(sx-3,sy-2,7,5))))
dim=round(width)
edge=tuple(range(6,round(g['ox']*2/width)-6,3))
ratios=[]
for side in range(4):
    depths=[]
    for t in edge:
        def point(inset):
            n=round(g['ox']*2/width)
            return [(t,inset),(n-inset,t),(t,n-inset),(inset,t)][side]
        base=ground_at(*point(.92))
        plain=ground_at(*point(2.75))
        depths.append(round(100*(1-base/max(1,plain)),2))
    ratios.append(round(float(np.median(depths)),2))
exterior=[]
for x,y in ((2760,170),(2800,190),(1240,175),(1070,205)):
    exterior.append(tissue(natural(x,y,300,100)))
sides={s:{'max_luminance_jump':max(j['luminance'] for j in d['joins']),'max_silhouette_jump': max(j['silhouette'] for j in d['joins']),'height_px':d['height_px']} for s,d in counts.items()}
out=dict(kit=kit,source_strip_checks=len([j for d in counts.values() for j in d['joins']]),sides=sides,base_darkening_median_percent=ratios,exterior_coherence=exterior)
(proof/'wall-audit.json').write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(out,ensure_ascii=False))

