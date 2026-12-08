import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

raw=Path(sys.argv[1])
data=json.loads((raw/'walls.json').read_text(encoding='utf8'))
root=Path(__file__).resolve().parents[2]
out=root/'public/assets/env'
kit=data['kit']
w,h=data['width'],data['height']
result=dict(variants=0,split=None,drop=None,cut=data['cut'],span=data['span'],runs=[],nearKeys={},sprites={})
measures={}
for s in data['profiles']:
    side=s['side']
    picture=Image.open(raw/f'side{side}.png').convert('RGBA')
    src=np.asarray(picture)
    alpha=src[:,:,3]>200
    gray=src[:,:,:3] @ np.array([.2126,.7152,.0722])
    runs=sorted(s['anchors'])
    joins=[]
    cuts=[l-s['left'] for l,*_ in runs]
    def seam_score(at):
        jointly=alpha[:,at-6:at+6].all(axis=1)
        if not np.any(jointly): return math.inf, math.inf
        luma=gray[jointly,at-6:at+6]
        jump=abs(float(luma[:,:6].mean()-luma[:,6:].mean()))
        crest=abs(int(np.flatnonzero(alpha[:,at-1])[0])-int(np.flatnonzero(alpha[:,at])[0]))
        return jump,crest
    if data.get('seamSearch'):
        radius,level=data['seamSearch']
        for i,nominal in enumerate(cuts[1:],1):
            options=[(x,*seam_score(x)) for x in range(nominal-radius,nominal+radius+1)]
            cuts[i]=min(options,key=lambda v:(v[1]>=level or v[2]>3,abs(v[0]-nominal) if v[1]<level and v[2]<=3 else v[1],v[2]))[0]
    for i,(l,r,x,y) in enumerate(runs):
        left=0 if i==0 else cuts[i]
        right=picture.width if i+1==len(runs) else cuts[i+1]
        a=picture.crop((left,0,right,picture.height))
        b=a.getchannel('A').getbbox()
        if b is None: raise ValueError(f'Empty side {side} strip {i}')
        im=a.crop(b)
        assert np.array_equal(np.asarray(im),src[b[1]:b[3],left+b[0]:left+b[2],:])
        key=f'whole_{side}_{i:02}'
        origin_x=round((x-y)*w/2)
        origin_y=round((x+y)*h/2)
        result['runs'].append([key,x,y,s['near']])
        if s['near']:result['nearKeys'][key]=True
        result['sprites'][key]={'size':[im.width,im.height,origin_x-(s['left']+left+b[0]),origin_y+s['top']-b[1]],'face':[[0,0],[im.width,0],[im.width,im.height],[0,im.height]]}
        im.save(out/f'{kit}_{key}.png',optimize=True)
        if i:
            jointly=alpha[:,left-6:left+6].all(axis=1)
            if not np.any(jointly): raise ValueError(f'No shared wall face at {side}:{left}')
            luma=gray[jointly,left-6:left+6]
            jump=abs(float(luma[:,:6].mean()-luma[:,6:].mean()))
            line=[]
            for col in (left-1,left):
                active=np.flatnonzero(alpha[:,col])
                line.append(int(active[0]))
            joins.append(dict(x=s['left']+left,y=line[1]-s['top'],luminance=round(jump,3),silhouette=abs(line[0]-line[1])))
    projected=[]
    for xx,yy in s.get('foot',[]):
        rows=np.flatnonzero(alpha[:,xx-s['left']])
        projected.append(yy+s['top']-int(rows[0]) if len(rows) else 0)
    stature=[round(z*w*math.sqrt(3/8),2) for z in s['z']]
    measures[side]=dict(joins=joins,height_px=projected or stature,mesh_height_px=stature)
header="import type { FrontAtlas } from './arena-front.ts';\nexport const ARENA_CONTINUOUS_DATA: Record<string,FrontAtlas> = "
script=root/'src/client/arena-continuous-data.ts'
table=json.loads(script.read_text(encoding='utf8').strip().removeprefix(header).removesuffix(';'))
table[kit]=result
script.write_text(header+json.dumps(table,separators=(',',':'),sort_keys=True)+';\n',encoding='utf8',newline='\n')
(raw/'audit.json').write_text(json.dumps(measures,separators=(',',':')),encoding='utf8')
print('ARENA_WALL_SOURCE',raw,flush=True)
print('ARENA_WALL_STRIPS',len(result['runs']),flush=True)
for s,d in measures.items():
    print('ARENA_WALL_SIDE',s,'LUMA',max(j['luminance'] for j in d['joins']),'TOP',max(j['silhouette'] for j in d['joins']),'HEIGHTS',d['height_px'],flush=True)

