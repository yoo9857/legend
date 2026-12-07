import argparse
import csv
import json
import math
import re
from itertools import combinations
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

parser=argparse.ArgumentParser()
parser.add_argument('chapter',type=int,nargs='?')
parser.add_argument('--metrics',type=Path)
args=parser.parse_args()
root=Path(__file__).resolve().parents[2]
env=root/'public/assets/env'
proof=root/'증거/화면'
proof.mkdir(parents=True,exist_ok=True)
with (root/'data/아레나미술.csv').open(encoding='utf-8-sig',newline='') as f:
    rows={int(list(r.values())[0]):list(r.values())[1] for r in csv.DictReader(f)}
def stats(line):
    return np.std(np.asarray(line.convert('L'),dtype=np.float64)).item()
def get(kit):
    atlas=(root/'src/client/arena-atlases'/f'{kit}.ts').read_text(encoding='utf8')
    return (json.loads(re.search(r'number\]> = (.*);',atlas)[1]),
            json.loads(re.search(r'ARENA_GROUND = (.*);',atlas)[1]))
def grab(kit,g,bounds):
    x,y,w,h=bounds
    n=g['chunk']
    out=Image.new('RGB',(w,h))
    for i in range(x//n,(x+w-1)//n+1):
        for j in range(y//n,(y+h-1)//n+1):
            p=env/f'{kit}_ground_{i}_{j}.jpg'
            if not p.exists():
                return None
            with Image.open(p) as pic:
                out.paste(pic,(i*n-x,j*n-y))
    return out
def mask(kit,n,m):
    w,h,ax,ay,_=m
    pad=Image.new('L',(1024,1024))
    with Image.open(env/f'{kit}_{n}.png') as x:
        a=x.convert('RGBA').getchannel('A')
        pad.paste(a,(512-round(2*ax),720-round(2*ay)))
    return np.asarray(pad)>=128
def board(chapter,kit,meta):
    font_path=Path('C:/Windows/Fonts/malgun.ttf')
    font=ImageFont.truetype(str(font_path),14) if font_path.exists() else ImageFont.load_default()
    keys=[k for k in meta if not re.fullmatch(r'brazier[1-7]',k)]
    wide,high,cols=192,195,5
    out=Image.new('RGB',(cols*wide+55,math.ceil(len(keys)/cols)*high+36),(128,128,128))
    draw=ImageDraw.Draw(out)
    draw.text((18,8),f'{chapter:02}  /  {kit}  /  ALL PROPS + BOUNDARIES',font=font,fill=(19,22,25))
    for i,k in enumerate(keys):
        x,y=26+wide*(i%cols),26+high*(i//cols)
        draw.line((x,y+high-32,x+wide-14,y+high-32),fill=(149,149,149))
        with Image.open(env/f'{kit}_{k}.png') as p:
            a=p.convert('RGBA')
            w,h,_,_,_=meta[k]
            scale=min(1,(wide-32)/w,(high-56)/h)
            fit=a.resize((max(1,round(w*scale)),max(1,round(h*scale))),Image.Resampling.LANCZOS)
            out.paste(fit,(x+(wide-16-fit.width)//2,y+high-32-fit.height),fit.getchannel('A'))
            draw.text((x+5,y+high-27),k,font=font,fill=(25,27,29))
            if scale<.999:
                draw.text((x+5,y+8),f'{scale:.2f}×',font=font,fill=(34,34,37))
    x=cols*wide+27
    draw.line((x,45,x,107),fill='white',width=2)
    for y in (45,107):draw.line((x-5,y,x+5,y),fill='white',width=2)
    draw.text((x-18,112),'62 px',font=font,fill='white')
    out.save(proof/f'{chapter}편-소품.png',optimize=True)
manifest={i:get(k) for i,k in rows.items()}
if args.chapter:
    board(args.chapter,rows[args.chapter],manifest[args.chapter][0])
all_metrics={}
wall={i:{j:mask(kit,j,manifest[i][0][j]) for j in ('wall_x0','wall_x1','wall_y0','wall_low_x0')} for i,kit in rows.items()}
matrix={}
for a,b in combinations(rows,2):
    per={}
    for key in wall[a]:
        x,y=wall[a][key],wall[b][key]
        per[key]=round((x&y).sum()/max(1,(x|y).sum()),4)
    matrix[f'{a}-{b}']=per
for stage,kit in rows.items():
    meta,g=manifest[stage]
    interior=[]
    for x,y in ((1665,780),(1640,1120),(2100,1024),(2360,1010),(2000,1250)):
        crop=grab(kit,g,(x,y,400,200))
        if crop is not None:interior.append(round(stats(crop),2))
    exterior=[]
    for x,y in ((2760,170),(2800,190),(1240,175),(1070,205)):
        crop=grab(kit,g,(x,y,300,100))
        if crop is not None:exterior.append(round(stats(crop),2))
    other=[v for key,per in matrix.items() if stage in map(int,key.split('-')) for v in per.values()]
    all_metrics[stage]=dict(kit=kit,wall_max_iou=max(other),ground_luminance=interior,edge_luminance=exterior,
        unique_props=sum(not key.startswith('wall_') and not re.fullmatch(r'brazier[1-7]',key) for key in meta),
        asset_bytes=sum(f.stat().st_size for f in env.glob(f'{kit}_*') if f.is_file()))
out=dict(wall_iou=matrix,wall_method='Native 2x alpha >=128, aligned sprite world origins, same representative indices for both axes and a near edge.',sample_method='Composited baked RGB ground rectangles, no UI, lighting effects, props or actors. Extensible evidence, not a whole-world minimum.',chapters=all_metrics)
if args.metrics:
    args.metrics.write_text(json.dumps(out,indent=2),encoding='utf8')
else:
    print(json.dumps(out,indent=2))
