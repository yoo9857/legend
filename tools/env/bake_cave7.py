import json
import math
import random
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, map_coordinates
from scipy.spatial import cKDTree

root = Path(__file__).resolve().parents[2]
out = root / 'public/assets/env'
atlas = root / 'src/client/cave7-assets.ts'
spec = json.loads(Path(sys.argv[1]).read_text())
source = atlas.read_text(encoding='utf8')
ground = json.loads(re.search(r'CAVE_GROUND = (.*);', source)[1])
meta = json.loads(re.search(r'number\]> = (.*);', source)[1])
size, width, height = (spec[k] for k in ('size','width','height'))
rng = np.random.default_rng(71048)
rand = random.Random(7093)
chunk, ox, oy = (ground[k] for k in ('chunk','ox','oy'))
clip = lambda x: np.clip(x,0,1)
tiles = np.array(spec['tiles']).reshape(size,size)
border = tiles.copy()
border[1:-1,1:-1] = 1
distance = distance_transform_edt(border)
noise_table = rng.uniform(-1,1,(256,256))
def noise(x,y,f):
    return map_coordinates(noise_table,[(y*f)%254,(x*f)%254],order=1,mode='wrap',prefilter=False)

def cells(step):
    a,b=np.meshgrid(np.arange(-12,size+14,step),np.arange(-12,size+14,step))
    points=np.column_stack([a.ravel(),b.ravel()])+rng.uniform(-.45,.45,(a.size,2))*step
    return cKDTree(points),rng.uniform(-1,1,len(points))

slabs=cells(4.2)
fractures=cells(1.5)
rubble=cells(.69)
def bed(tree,x,y):
    dist,idx=tree[0].query(np.column_stack([x.ravel(),y.ravel()]),k=2)
    gap=(dist[:,1]-dist[:,0]).reshape(x.shape)
    return gap,tree[1][idx[:,0]].reshape(x.shape)

pools=[(33,34,3.4,1.55),(35.8,34.6,1.7,.92),(31.2,35.7,.9,.41),(9,26,4.3,2.6),(12,28,2.1,.91),(49,55,4.1,1.7),(51,54,1.6,.87),(27,4,3.5,1.2)]
def bake_ground(x,y):
    broad=noise(x,y,.42)
    mid=noise(x+9,y,2.1)
    fine=noise(x,y,10)
    grit=noise(x,y,26)
    line,tone=bed(slabs,x+.65*broad+.16*mid,y+.49*noise(y,x,.72)+.07*fine)
    secondary,_=bed(fractures,x+.27*mid,y+.21*broad)
    ao=map_coordinates(distance,[y-.5,x-.5],order=1,mode='nearest',prefilter=False)
    drift=clip(.95-ao*.21+.46*broad+.15*mid)
    grain=9*mid+6*fine+3*grit
    fissure=clip(1-secondary/.054)*clip(.20+1.65*broad)
    split=clip(1-line/.085)
    shelf=np.exp(-((line-.105)/.09)**2)
    light=73+11*tone+14*broad+grain-39*split+13*shelf-27*fissure
    light+=drift*(8+11*grit)
    warm=8*tone+9*drift+5*mid
    color=np.stack([light+warm,light+1,light+4-warm*.52],axis=-1)
    for px,py,rx,ry in pools:
        if np.min(abs(x-px))>rx*1.5 or np.min(abs(y-py))>ry*1.5: continue
        dx,dy=(x-px)/rx,(y-py)/ry
        d=np.hypot(dx,dy)+.16*broad+.07*mid
        rim=clip((1.24-d)*5)*.57
        color*=1-rim[...,None]
        band=noise(x+y,(x+y)*3.8,.85)
        glint=np.exp(-((dy+.49+.19*dx)/.19)**2)*clip(.57+band)*33
        glint+=np.exp(-((d-.93)/.036)**2)*clip(.2-dy)*30
        ripple=clip(np.cos(37*np.hypot(dx-.26,(dy+.14)*.71))-.87)*np.exp(-3*(dx-.26)**2-2*(dy+.14)**2)*49
        water=15+5*broad+4*band+glint+ripple
        water=np.stack([water*.88,water+5,water+9],axis=-1)
        blend=clip((1-d)*18)[...,None]
        color=color*(1-blend)+water*blend
    edge=np.minimum.reduce([x,y,size-x,size-y])
    outside=edge<0
    if outside.any():
        gap,rock=bed(rubble,x+.10*mid,y+.11*fine)
        facet=noise(x*.85+y*.21,y*1.9,2.8)
        ridge=clip(gap/.24)
        mass=(48+22*rock+18*facet+grain+34*ridge)*clip((edge+3.2)/2.25)**.8
        color[outside]=np.stack([7+mass*.83,6+mass*.91,10+mass],axis=-1)[outside]
    return np.uint8(np.clip(color*np.where(outside,1,.59+.41*clip(ao/1.85))[...,None],0,255))

keys=[tuple(map(int,k.split('_'))) for k in ground['chunks']]
minx,miny=np.min(keys,axis=0)*chunk
maxx,maxy=(np.max(keys,axis=0)+1)*chunk
canvas=Image.new('RGB',(maxx-minx,maxy-miny))
for cx,cy in keys:
    xx,yy=np.meshgrid(np.arange(chunk)+cx*chunk-ox+.5,np.arange(chunk)+cy*chunk-oy+.5)
    canvas.paste(Image.fromarray(bake_ground(xx/width+yy/height,yy/height-xx/width)),(cx*chunk-minx,cy*chunk-miny))
draw=ImageDraw.Draw(canvas,'RGBA')
def project(x,y):
    return (ox-minx+(x-y)*width/2,oy-miny+(x+y)*height/2)
talus=Image.open(out/'cave7_wall_corner_outer.png').convert('RGBA')
scree=[]
for side in range(4):
    for i in range(int(size*3.8)):
        along=rand.uniform(-1,size+1)
        offset=rand.uniform(.52,3)
        x,y=[(along,-offset),(-offset,along),(along,size+offset),(size+offset,along)][side]
        scree.append((x+y,x,y,offset))
for _,x,y,offset in sorted(scree):
    u,v=project(x,y)
    w=rand.randint(17,43)
    h=round(w*rand.uniform(.34,.69))
    rock=talus.resize((w,h),Image.Resampling.LANCZOS)
    if rand.random()<.5:
        rock=rock.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    alpha=rock.getchannel('A').point(lambda a:a*min(1,max(0,(3.1-offset)/1.9)))
    canvas.paste(rock.convert('RGB'),(round(u-w/2),round(v-h*.74)),alpha)
for i in range(35000):
    x,y=rand.uniform(0,size),rand.uniform(0,size)
    edge=min(x,y,size-x,size-y)
    if edge>rand.uniform(1,5) and rand.random()>.07: continue
    if any(((x-px)/rx)**2+((y-py)/ry)**2<1.3 for px,py,rx,ry in pools): continue
    u,v=project(x,y)
    r=rand.uniform(.7,3.2)
    draw.polygon([(u-r,v),(u,v-r*.57),(u+r,v),(u+.3*r,v+r*.46)],fill=(28,27,26,135))
    draw.line([(u-r,v),(u,v-r*.57),(u+r*.45,v-r*.24)],fill=(178,168,144,125))
for x,y in [(33,26),(36,31),(30,35),(27,4),(26,5),(53,53),(11,24),(40,41)]:
    for j in range(4):
        dx=rand.uniform(-.06,.06)+j*.115
        length=rand.uniform(.72,1.6)
        pts=[project(x+dx+t*.32+t*t*.17,y+t*length) for t in np.linspace(0,1,18)]
        draw.line([(u+1,v+1) for u,v in pts],fill=(169,153,124,138),width=3)
        draw.line(pts,fill=(20,20,23,215),width=2)
for x,y in [(34,28),(9,25),(50,54)]:
    for i in range(280):
        t=rand.random()
        u,v=project(x+.64*math.sin(t*2)+rand.gauss(0,.15),y+t*3.2+rand.gauss(0,.19))
        r=rand.uniform(1,7)*(1-.55*t)
        draw.ellipse((u-r,v-r*.43,u+r,v+r*.43),fill=(42,24,24,rand.randint(14,53)))
for cx,cy in keys:
    u,v=cx*chunk-minx,cy*chunk-miny
    canvas.crop((u,v,u+chunk,v+chunk)).save(out/f'cave7_ground_{cx}_{cy}.jpg',quality=94,subsampling=0)

u,v=np.meshgrid(np.linspace(-1,1,width*2),np.linspace(-1,1,height*2))
falloff=np.hypot(u,v)
roughness=noise(u+19,v+11,17)
alpha=np.uint8(201*clip(1-falloff+.05*roughness)**1.4)
contact=np.empty((height*2,width*2,4),dtype=np.uint8)
contact[:,:,:3]=(4,7,9)
contact[:,:,3]=alpha
Image.fromarray(contact).save(out/'cave7_contact.png')

base=Image.open(out/'cave7_brazier.png').convert('RGBA')
w,h,ax,ay,layer=meta['brazier']
scale=width/math.sqrt(2)*2
rim=ay*2-scale*.866*1.20
top=math.ceil(scale*.98)
for frame in range(8):
    phase=frame*math.tau/8
    img=Image.new('RGBA',(base.width,base.height+top))
    img.alpha_composite(base,(0,top))
    draw=ImageDraw.Draw(img,'RGBA')
    u,v=ax*2,top+rim
    for j in range(3):
        t=(frame/8+j/3)%1
        r=2+4*t
        px=u+math.sin(t*6)*9+8*t
        py=v-31-38*t
        draw.ellipse((px-r,py-r,px+r,py+r),fill=(99,105,108,int(55*(1-t))))
    for j in range(7):
        a=j*2.4
        bx=u+math.sin(a)*scale*.27
        by=v+math.cos(a)*3
        height=scale*(.38+.36*(.5+.5*math.sin(phase+a)))
        for ratio,color in [(1,(220,65,12,245)),(.76,(255,151,30,255)),(.45,(255,228,116,255))]:
            pts=[]
            for side,ts in [(-1,np.linspace(0,1,17)),(1,np.linspace(1,0,17))]:
                for t in ts:
                    bend=scale*.12*t*math.sin(t*5+phase+a)
                    width_at_t=scale*.115*(1-t)**.8*(.7+.3*math.sin(t*7))
                    pts.append((bx+bend+side*width_at_t*ratio,by-height*t*ratio))
            draw.polygon(pts,fill=color)
    for j in range(5):
        t=(frame/8+j/5)%1
        px=u+math.sin(t*7+j)*13
        py=v-12-52*t
        draw.ellipse((px,py,px+2,py+3),fill=(254,173,68,int(255*(1-t))))
    key='brazier'+(str(frame) if frame else '')
    img.save(out/f'cave7_{key}.png')
    meta[key]=[w,h+top/2,ax,ay+top/2,layer]
atlas.write_text(re.sub(r'(?<=number\]> = ).*?;',lambda m:json.dumps(meta,separators=(',',':'))+';',source,count=1),encoding='utf8')
