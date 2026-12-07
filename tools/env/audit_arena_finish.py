import argparse
import csv
import json
import re
from pathlib import Path

import numpy as np
from PIL import Image,ImageDraw,ImageFont
from scipy.ndimage import gaussian_filter,sobel

root=Path(__file__).resolve().parents[2]
proof=root/'증거/화면'
env=root/'public/assets/env'
parser=argparse.ArgumentParser()
parser.add_argument('chapter',type=int)
parser.add_argument('--proof',type=Path,default=proof)
parser.add_argument('--measure-only',action='store_true')
args=parser.parse_args()
n=args.chapter
with (root/'data/아레나미술.csv').open(encoding='utf-8-sig',newline='') as f:
    kit=next(list(r.values())[1] for r in csv.DictReader(f) if int(list(r.values())[0])==n)
atlas=(root/'src/client/arena-atlases'/f'{kit}.ts').read_text(encoding='utf8')
meta=json.loads(re.search(r'number\]> = (.*);',atlas)[1])
ground=json.loads(re.search(r'ARENA_GROUND = (.*);',atlas)[1])
def shot(view):
    suffix='중앙-화면' if n==7 and view=='중앙' else view
    candidates=sorted(args.proof.glob(f'{n}편-*-{suffix}.png'))
    if len(candidates)!=1:raise ValueError((view,candidates))
    return Image.open(candidates[0]).convert('RGB')
centre=shot('중앙')
patches=((150,560,550,760),(1000,600,1400,800),(150,250,550,450))
def coherence(im,rect):
    luma=np.asarray(im.crop(rect),dtype=float)@np.array([.2126,.7152,.0722])
    br=gaussian_filter(luma,2)
    gx,gy=sobel(br,axis=1),sobel(br,axis=0)
    a,b,c=(gaussian_filter(x,12) for x in (gx*gx,gy*gy,gx*gy))
    return float(np.median(np.hypot(a-b,2*c)/np.maximum(a+b,1.e-8)))
def baked_patch(x,y,w,h):
    chunk=ground['chunk']
    out=Image.new('RGB',(w,h))
    for i in range(x//chunk,(x+w-1)//chunk+1):
        for j in range(y//chunk,(y+h-1)//chunk+1):
            with Image.open(env/f'{kit}_ground_{i}_{j}.jpg') as pic:
                out.paste(pic,(i*chunk-x,j*chunk-y))
    return out
outside=[round(np.asarray(baked_patch(x,y,300,100).convert('L')).std(),3) for x,y in ((2760,170),(2800,190),(1240,175),(1070,205))]
stats=dict(chapter=n,kit=kit,coherence=[round(coherence(centre,r),4) for r in patches],outside_sigma=outside,unique_props=sum(not k.startswith('wall_') and not re.fullmatch(r'brazier[1-7]',k) for k in meta),asset_bytes=sum(p.stat().st_size for p in env.glob(f'{kit}_*') if p.is_file()))
print(json.dumps(stats,ensure_ascii=False))
if args.measure_only:raise SystemExit()
proof=args.proof
centre.crop((115,410,915,860)).save(proof/f'{n}편-근접-바닥.png',optimize=True)
shot('원경').crop((360,80,1160,530)).save(proof/f'{n}편-근접-외곽.png',optimize=True)
font_path=Path('C:/Windows/Fonts/malgun.ttf')
font=ImageFont.truetype(str(font_path),19) if font_path.exists() else ImageFont.load_default()
max_width=1880
rows=[]
current=[]
x=20
for key,value in meta.items():
    if re.fullmatch(r'brazier[1-7]',key):continue
    w,h,ax,ay,_=value
    cell=max(round(w)+34,round(font.getlength(key))+24)
    if x+cell>max_width-105 and current:
        rows.append(current)
        current=[]
        x=20
    current.append((key,x,round(w),round(h),ay,cell))
    x+=cell
if current:rows.append(current)
heights=[max(69,round(max(p[4] for p in row)))+max(29,round(max(p[3]-p[4] for p in row)))+40 for row in rows]
board=Image.new('RGB',(max_width,sum(heights)+48),(128,128,128))
draw=ImageDraw.Draw(board)
draw.text((20,12),f'{n}편 {kit} | 게임 화면 1:1 | 원점 발밑',font=font,fill=(21,23,26))
y=44
for row,high in zip(rows,heights):
    baseline=y+max(69,round(max(p[4] for p in row)))
    draw.line((18,baseline,max_width-18,baseline),fill=(112,112,112))
    for key,x,w,h,ay,cell in row:
        with Image.open(env/f'{kit}_{key}.png') as pic:
            sprite=pic.convert('RGBA').resize((w,h),Image.Resampling.LANCZOS)
            board.paste(sprite,(x+(cell-w)//2,round(baseline-ay)),sprite.getchannel('A'))
        draw.text((x+5,y+high-27),key,font=font,fill=(15,17,20))
    for label,bar,color,xx in [('62',62,(111,10,18),max_width-97),('15',15,(14,69,33),max_width-54)]:
        draw.line((xx,baseline-bar,xx,baseline),fill=color,width=4)
        draw.text((xx-8,baseline+4),label,font=font,fill=color)
    y+=high
board.save(proof/f'{n}편-소품.png',optimize=True)
