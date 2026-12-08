import csv
import json
import math
import random
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt, map_coordinates
from scipy.spatial import cKDTree, ConvexHull

root = Path(__file__).resolve().parents[2]
out = root / 'public/assets/env'
spec = json.loads(Path(sys.argv[1]).read_text())
kit = spec['art']['kit']
kit_path = root / 'data' / f'arena-kit-{kit}.csv'
theme = None
modern = None
if kit_path.is_file():
    with kit_path.open(encoding='utf-8-sig',newline='') as kit_file:
        settings={r['kind']:json.loads(r['spec']) for r in csv.DictReader(kit_file) if r['kind'] in ('ground','round2')}
        theme=settings['ground']
        modern=settings.get('round2')
refined=theme.get('terrainFinish') if theme else None
atlas = root / 'src/client/arena-atlases' / f'{kit}.ts'
source = atlas.read_text(encoding='utf8')
ground = json.loads(re.search(r'ARENA_GROUND = (.*);', source)[1])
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

directions=np.array([(math.cos(i*math.tau/16),math.sin(i*math.tau/16)) for i in range(16)])
gradient_table=np.random.default_rng(31329).integers(len(directions),size=(256,256))
def gradient_at(u,v):
    i,j=np.floor(u).astype(np.int32),np.floor(v).astype(np.int32)
    a,b=u-i,v-j
    ease=lambda t:t**3*(t*(t*6-15)+10)
    def corner(di,dj):
        index=gradient_table[(j+dj)&255,(i+di)&255]
        return directions[index,0]*(a-di)+directions[index,1]*(b-dj)
    k,l=ease(a),ease(b)
    return 1.55*((corner(0,0)*(1-k)+corner(1,0)*k)*(1-l)+(corner(0,1)*(1-k)+corner(1,1)*k)*l)

def gradient_noise(x,y,f):
    return gradient_at((x*.83+y*.16)*f,(y*.83+x*.16)*f)

def organic(x,y,f):
    return .73*gradient_noise(x,y,f)+.27*gradient_noise(x+17.51,y-39.24,f*2.17)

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

pools=theme.get('pools',[]) if theme else [(33,34,3.4,1.55),(35.8,34.6,1.7,.92),(31.2,35.7,.9,.41),(9,26,4.3,2.6),(12,28,2.1,.91),(49,55,4.1,1.7),(51,54,1.6,.87),(27,4,3.5,1.2)]
def tiger_ground(x,y):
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

def path_distance(x,y,path):
    ax,ay,bx,by,cx,cy,w=path
    distance=np.full_like(x,1000.)
    prev=(ax,ay)
    for t in np.linspace(.08,1,13):
        qx=(1-t)**2*ax+2*(1-t)*t*bx+t*t*cx
        qy=(1-t)**2*ay+2*(1-t)*t*by+t*t*cy
        dx,dy=qx-prev[0],qy-prev[1]
        f=clip(((x-prev[0])*dx+(y-prev[1])*dy)/(dx*dx+dy*dy+.0001))
        distance=np.minimum(distance,np.hypot(x-prev[0]-f*dx,y-prev[1]-f*dy)/w)
        prev=qx,qy
    return distance

glow_alpha=None

def theme_ground(x,y):
    global glow_alpha
    glow_alpha = None
    base=np.array(theme['base'])
    shade=np.array(theme['shadow'])
    detail=np.array(theme['detail'])
    outside=np.array(theme['outside'])
    mode=theme['mode']
    surface = organic if refined else noise
    broad=surface(x,y,.39)
    mid=surface(x+9,y,2.0)
    chips=surface(x,y,11)
    grit=gradient_noise(x-8,y+1,30) if refined else noise(x,y,30)
    ao=map_coordinates(distance,[y-.5,x-.5],order=1,mode='nearest',prefilter=False)
    damp=clip((broad+.29)*.63+.14*mid)
    color=shade+ (base-shade)*clip(.64+broad*(.18 if refined else .32)+mid*.09)[...,None]
    grain=(7*mid+5*chips+4*grit)
    color+=grain[...,None]
    path=np.zeros_like(x)
    for route in theme.get('paths',[]):
        d=path_distance(x,y,route)+.20*mid+.14*chips
        path=np.maximum(path,clip((1.03-d)*1.85))
    if mode in ('gravel','cave','flagstone','moss'):
        line,tone=bed(slabs,x+.26*mid,y+.46*broad)
        sub,_=bed(fractures,x+.30*mid,y+.21*broad)
        broken=clip(1-line/.085)
        rock_relief=16*tone-26*broken+14*np.exp(-((line-.096)/.075)**2)-16*clip(1-sub/.052)*clip(.27+1.61*broad)
        if mode=='gravel':
            wash=clip(.56+.53*broad+.29*mid)*(1-.73*path)
            color+=rock_relief[...,None]*(.16+.41*wash[...,None])
            packed=surface(x-41,y+13,3.6) if refined else noise(x*.52+y*.11,y*.89,3.6)
            color+=(path*(9*packed+4.6*chips))[...,None]
        elif mode=='moss':
            color+=rock_relief[...,None]*(.23+.28*path[...,None])
        else:
            color+=rock_relief[...,None]*(.65+.35*path[...,None])
    if mode=='dirt':
        lawn=clip(.32+.53*broad+.35*mid-1.18*path) if refined else clip(.58+.78*broad+.39*mid-1.37*path)
        color=color*(1-lawn[...,None]*.64)+ detail*lawn[...,None]*.64
        if refined and refined.get('yardColor'):
            packed=path*.65
            for cx,cy,rx,ry in refined['yards']:
                footprint=clip((1-np.hypot((x-cx)/rx,(y-cy)/ry)+.065*broad)*3.7)
                packed=np.maximum(packed,footprint*.77)
            yard=np.array(refined['yardColor'])+(8*mid+4*chips)[...,None]
            color=color*(1-packed[...,None])+yard*packed[...,None]
        worn=clip(.45+.75*mid+.38*chips)*path
        color+=worn[...,None]*np.array((22,13,5))
        matting=(surface(x+11,y-9,8) if refined else noise(x+y*.22,y,8))*chips*8*(1-path)
        color+=matting[...,None]
        breeze=surface(x-23,y,4.4) if refined else noise(x*.54+y*.25,y*1.14,4.4)
        pits,_=bed(fractures,x+.28*chips,y+.19*mid)
        rill=clip(1-pits/.037)*path*clip(.16+.65*mid)
        relief=(3 if refined else 16)*(surface(x+.15,y-.15,.6)-surface(x-.11,y+.11,.6))
        color+=(relief+5*breeze-rill*13)[...,None]
        ruts=refined.get('roadRuts') if refined else None
        if ruts:
            offset,softness,depth,edge_light=ruts
            def lane(shift):
                return path_distance(x+shift,y,theme['paths'][0])*theme['paths'][0][-1]
            track=np.minimum(lane(offset),lane(-offset))
            road_tint=refined.get('roadTint')
            if road_tint:
                road_distance=path_distance(x,y,theme['paths'][0])
                wear=clip((1-road_distance+.12*mid)*1.9)*road_tint[3]
                road=np.array(road_tint[:3])+(7*mid+4*chips)[...,None]
                color=color*(1-wear[...,None])+road*wear[...,None]
            relief=-depth*np.exp(-(track/softness)**2)+edge_light*np.exp(-((track-softness*1.8)/softness)**2)
            color+=(path*relief*clip(.61+.45*mid+.14*chips))[...,None]
    elif mode=='snow':
        wind=(surface(x+24,y,2.8) if refined else noise(x*.28+y*.14,y*2.6,2.8))*6
        scoured=clip((.25-broad+.22*mid)*.69)
        color=color*(1-path[...,None]*.45)+detail*path[...,None]*.45
        color-=((14*scoured-wind)+17*path*clip(.35+mid))[...,None]
    elif mode=='moss':
        lush=clip(.5+1.02*broad+.46*mid-.57*path)
        color=color*(1-lush[...,None]*.72)+detail*lush[...,None]*.72
    else:
        dry=clip(path*.83+.13+mid*.21)
        color=color*(1-dry[...,None]*.48)+detail*dry[...,None]*.48
    for tx,ty,rx,ry in theme.get('terraces',[]):
        dx,dy=(x-tx)/rx,(y-ty)/ry
        footprint=clip((1.08-(dx**4+dy**4)**.25)*6)*(1-.76*path)
        course=((y-ty)-.19*(x-tx)+.46*broad+.18*mid)/1.35
        step=course-np.floor(course)
        ledge=np.exp(-((step-.19)/.087)**2)
        shade_course=np.exp(-((step-.31)/.115)**2)
        beds=12*(surface(x+33,y-11,3.4) if refined else noise(x*1.10,y*.22,3.4))
        color+=footprint[...,None]*(ledge[...,None]*np.array((23,16,9))-shade_course[...,None]*np.array((34,30,23))+beds[...,None])
        sprouts=clip(.58+.43*mid+.22*grit)*footprint*np.exp(-((step-.59)/.22)**2)
        color=color*(1-sprouts[...,None]*.18)+np.array((89,106,66))*sprouts[...,None]*.18
    for cx,cy,rx,ry,angle,spacing in theme.get('furrowBeds',[]):
        a=math.radians(angle)
        dx,dy=x-cx,y-cy
        u,v=math.cos(a)*dx-math.sin(a)*dy,math.sin(a)*dx+math.cos(a)*dy
        bed_region=clip((1.02-(abs(u/rx)**5+abs(v/ry)**5)**.2+.065*broad)*7)*(1-path)
        row=np.sin((v+.22*broad+.07*mid)*math.tau/spacing)
        groove=np.maximum(0,-row)**2
        halo=bed_region*(15*row-10*groove+3.5*chips)
        color+=halo[...,None]*np.array((1.20,1.0,.60))
    if theme.get('riverbed'):
        river=np.minimum.reduce([path_distance(x,y,s) for s in theme['riverbed']])+.12*broad+.07*mid
        silt=clip((1.05-river)*5.5)
        cut=np.exp(-((river-1.03)/.18)**2)
        cobble,tone=bed(fractures,x+.13*mid,y+.19*broad)
        dampcut=clip(1-cobble/.062)*theme['riverbedCracks']
        base=np.array(theme['riverbedColor'])+(12*tone-18*dampcut+6*chips)[...,None]
        color=color*(1-silt[...,None]*.77)+base*silt[...,None]*.77-cut[...,None]*np.array([22,15,9])
    if theme.get('halves'):
        halves=theme['halves']
        west,east=halves['west'],halves['east']
        basis=clip(.52+.61*broad+.13*mid)
        coarse=(y+west['angle']*x+.34*broad)/west['courses']
        course=coarse-np.floor(coarse)
        run=path_distance(x,y,west['channel'])
        wet=clip((1-run)*10)
        strata=np.exp(-((course-.16)/.11)**2)-np.exp(-((course-.39)/.11)**2)
        cold=np.array(west['shadow'])+(np.array(west['base'])-np.array(west['shadow']))*basis[...,None]
        cold+=(20*strata*(wet if refined else 1)+12*mid-12*wet)[...,None]
        line,tone=bed(slabs,x*east['scale']+.23*mid,y*east['scale']+.22*chips)
        hot=np.array(east['shadow'])+(np.array(east['base'])-np.array(east['shadow']))*basis[...,None]
        hot+=(19*tone+10*grit)[...,None]+np.exp(-((line-.087)/.067)**2)[...,None]*np.array(east['rim'])*.23
        hot-=clip(1-line/.062)[...,None]*np.array(east['crack'])*.76
        split=clip(.5+(x-halves['at']+.15*broad)/halves['blend'])
        color=color*.28+(cold*(1-split[...,None])+hot*split[...,None])*.72
    if theme.get('ritualDivide'):
        spec=theme['ritualDivide']
        x0,y0,x1,y1,x2,y2=spec['curve']
        t=clip((y-y0)/(y2-y0))
        midline=(1-t)**2*x0+2*(1-t)*t*x1+t*t*x2
        v=x-midline
        footprint=clip((spec['bedWidth']*.5-abs(v))*24)
        color=color*(1-.73*footprint[...,None])+np.array(spec['interior'])*.73*footprint[...,None]
        rail=np.exp(-((abs(v)-spec['rails'])/spec['railWidth'])**2)
        repeat=(y/spec['repeat']+.5)%1-.5
        diamond=abs(v)*2.4+abs(repeat)*3.6
        inset=np.exp(-((diamond-.47)/.08)**2)*(abs(v)<.36)
        for cy in spec['knots']:
            radius=np.hypot(v,(y-cy)*.56)
            rail=np.maximum(rail,np.exp(-((radius-spec['jointRadius'])/.052)**2))
        color=color*(1-.72*rail[...,None])+np.array(spec['border'])*.72*rail[...,None]
        color+=np.array(spec['glyph'])*inset[...,None]*.54
    sun=theme.get('dapple')
    if sun:
        canopy=surface(x+51,y-15,.52)+.27*surface(x,y+5,1.1) if refined else noise(x*.84+y*.24,y*.84,.37)+.36*noise(x+.3*y,y*.88,1.6)
        rays=clip((canopy-.13)*3.4)
        gleam=rays*sun['strength']*(.80+.20*clip(path))
        color=color*(1-gleam[...,None])+gleam[...,None]*np.array(sun['color'])
    split=theme.get('split')
    if split:
        t=clip((x-size/2+broad*.9)/8+.5)
        color+=np.array(split[0])*(1-t[...,None])+np.array(split[1])*t[...,None]
    streams=theme.get('streams',[]) or ([theme['stream']] if theme.get('stream') else [])
    if streams:
        d=np.minimum.reduce([path_distance(x,y,s) for s in streams])+.19*broad+.09*mid
        water=clip((1-d)*17)
        rim=clip((1.20-d)*4)*.39
        rip=.021*grain+clip(-.24+np.cos((x+y*.37)*11+7*d))*.18
        shallows=np.exp(-((d-.84)/.25)**2)
        river=np.array(theme.get('water',[38,68,68]))+(26*rip+grain*.35)[...,None]+shallows[...,None]*np.array((13,22,14))
        banks=refined.get('waterBanks') if refined else None
        if banks:
            channel=clip((1.31-d)*4.5)*clip((d-.78)*6.4)
            shingle=np.exp(-((d-1.14)/.095)**2)
            stone_gap,stone_tone=bed(rubble,x+.1*mid,y+.13*broad)
            fringe=shingle*clip((stone_gap-.027)*17)*clip(.44+.64*mid)
            banks_base=np.array(banks['damp'])+(chips*9)[...,None]
            river=np.array(theme['water'])+(-banks['depth']*(1-clip(d))+.50*grain)[...,None]
            river+=np.exp(-((d-.72)/.17)**2)[...,None]*np.array(banks['shallows'])
            wave=clip((surface(x+51,y-11,9)+.30)*2.2)*np.exp(-((d-.48)/.055)**2)
            river+=np.array(banks['glints'])*wave[...,None]
            color=color*(1-channel[...,None])+banks_base*channel[...,None]
            color+=np.array(banks['stone'])*fringe[...,None]
        else:
            color=color*(1-rim[...,None])
        color=color*(1-water[...,None])+river*water[...,None]
    ice_cracks=None
    for px,py,rx,ry in pools:
        if np.min(abs(x-px))>rx*1.6 or np.min(abs(y-py))>ry*1.6: continue
        d=np.hypot((x-px)/rx,(y-py)/ry)+.16*broad+.055*mid
        wet=clip((1.25-d)*3.8)
        color-=wet[...,None]*np.array((22,20,11))
        water=clip((1-d)*16)
        glint=11*np.exp(-(((y-py)/ry+.29)/.24)**2)*(1+mid*.64)
        tint=np.array(theme.get('water',[27,39,53]))
        if mode=='snow':
            if ice_cracks is None:
                line,_=bed(fractures,x+.11*mid,y+.14*broad)
                ice_cracks=clip(1-line/.027)
            shore=np.exp(-((d-.92)/.041)**2)
            glint+=13*shore+17*ice_cracks-8*d
        if refined and refined.get('waterBanks') and (px,py,rx,ry)==tuple(theme['spring']):
            spring=refined['waterBanks']
            stone_gap,stone_tone=bed(rubble,x+.11*mid,y+.09*chips)
            ridge=np.exp(-((d-1.035)/.100)**2)*clip((stone_gap+.018)*16)
            color=color*(1-ridge[...,None])+ridge[...,None]*(np.array(spring['rim'])+(stone_tone*10)[...,None])
            glint+=spring['springGlow']*np.exp(-(d/.59)**2)+8*surface(x+44,y+6,6)
        color=color*(1-water[...,None])+(tint+(glint+4*chips)[...,None])*water[...,None]
    if modern:
        contrast=modern.get('groundContrast',34)
        macro=surface(x+29,y-36,.47) if refined else noise(x+y*.19,y-x*.16,.47)
        grooves=surface(x-9,y+16,4.2) if refined else noise(x*.66+y*.26,y*1.51,4.2)
        if refined:
            contrast=refined['contrast']
            color+=(contrast*(.36*broad+.22*macro+.43*grooves+.23*grit)-3)[...,None]
            u,v=(x-y)*width/2,(x+y)*height/2
            p,q=refined['surfaceScale']
            dust=gradient_at(u/p+7.31,v/p-9.88)
            grit_veil=gradient_at(u/q-31.3,v/q-5.04)
            color+=(refined['surfaceDetail']*(.56*dust+.44*grit_veil))[...,None]
        else:
            color+=(contrast*(.64*broad+.42*macro+.29*grooves+.17*grit)-6)[...,None]
        if mode=='flagstone':
            centre=theme.get('court',[32,30,13,11])
            cx,cy,rx,ry=centre
            edge_dist=np.hypot((x-cx)/rx,(y-cy)/ry)+.04*broad
            bond,tone=bed(fractures,x+.20*mid,y+.21*broad)
            joint=clip(1-bond/.071)
            lip=np.exp(-((bond-.10)/.067)**2)
            coverage=clip((1.12-edge_dist)*5)
            worked=refined.get('workedPaving') if refined else None
            if worked:
                span,rise,warp,thick,tonal=worked['bond']
                v=(y+warp*broad+.14*mid)/rise
                row=np.floor(v)
                u=(x+warp*surface(x+26,y-28,.54)+.11*mid)/span+row*worked['stagger']
                row_gap=np.abs(v-np.round(v))*rise
                column_gap=np.abs(u-np.round(u))*span
                gap=np.minimum(row_gap,column_gap)
                chipped=clip((thick*(1.18+.78*chips)-gap)/thick)
                edge=np.exp(-((gap-thick*1.31)/(thick*.62))**2)
                tint=gradient_at(np.floor(u)*.73+.41,np.floor(v)*.81+.37)
                paving=tonal[0]*tint-tonal[1]*chipped+tonal[2]*edge+tonal[3]*grit
                color+=(coverage*paving)[...,None]
                for cx,cy,rx,ry,angle in worked.get('seals',[]):
                    if np.min(abs(x-cx))>rx*1.25 or np.min(abs(y-cy))>ry*1.25:continue
                    ax,ay=(x-cx)/rx,(y-cy)/ry
                    d=np.hypot(ax,ay)+.009*mid
                    theta=np.arctan2(ay,ax)+math.radians(angle)
                    main=np.exp(-((d-.94)/.026)**2)
                    inner=np.exp(-((d-.79)/.018)**2)*clip(.30+1.45*np.sin(theta*7)**2)
                    teeth=clip((.92-d)*15)*clip((d-.79)*20)*clip(np.cos(theta*12)-.75)
                    cut=np.exp(-((d-.91)/.021)**2)
                    mark=(main*.40+inner*.24+teeth*.50)*clip(.59+.66*mid)
                    color=color*(1-mark[...,None])+np.array(worked['inlay'])*mark[...,None]-cut[...,None]*worked['cut']
            else:
                color+=(coverage*(19*tone-39*joint+18*lip-11*grit))[...,None]
        if mode=='snow':
            for track in theme.get('snowTracks',[]):
                px,py,mx,my,qx,qy,_=track['route']
                if np.min(x)>max(px,mx,qx)+1 or np.max(x)<min(px,mx,qx)-1 or np.min(y)>max(py,my,qy)+1 or np.max(y)<min(py,my,qy)-1: continue
                length=math.hypot(qx-px,qy-py)
                count=max(2,round(length/track['stride']))
                for j in range(count):
                    t=(j+.5)/count
                    cx=(1-t)**2*px+2*(1-t)*t*mx+t*t*qx
                    cy=(1-t)**2*py+2*(1-t)*t*my+t*t*qy
                    if not (np.min(x)-.5<cx<np.max(x)+.5 and np.min(y)-.5<cy<np.max(y)+.5): continue
                    ux=(1-t)*(mx-px)+t*(qx-mx)
                    uy=(1-t)*(my-py)+t*(qy-my)
                    ratio=math.hypot(ux,uy) or 1
                    ux,uy=ux/ratio,uy/ratio
                    foot=.115 if j%2 else -.115
                    fx,fy=x-cx+uy*foot,y-cy-ux*foot
                    d=((fx*ux+fy*uy)/track['length'])**2+((fx*uy-fy*ux)/track['width'])**2
                    color-=(21*np.exp(-d*2.13))[...,None]
            cap=theme.get('openSnowCeiling',255)
            luminance=color @ np.array([.299,.587,.114])
            color-=np.maximum(0,luminance-cap)[...,None]

        if theme.get('mineral'):
            molten=theme['mineral']
            glow_alpha=np.zeros(x.shape)
            if molten.get('veins'):
                halo_all=np.zeros(x.shape)
                core_all=np.zeros(x.shape)
                border_dist=np.minimum.reduce([x,y,size-x,size-y])
                edge_fade=clip(1+border_dist/molten['edgeFade'])
                minx0,maxx0,miny0,maxy0=np.min(x),np.max(x),np.min(y),np.max(y)
                u,v=(x-y)*width*.5,(x+y)*height*.5
                jitter=molten['irregularity']*(.7*chips+.3*mid)
                for level,points in molten['veins']:
                    power=molten['levels'][level]
                    last=len(points)-2
                    for i,((px,py,w),(qx,qy,w1)) in enumerate(zip(points,points[1:])):
                        if minx0>max(px,qx)+1.6 or maxx0<min(px,qx)-1.6 or miny0>max(py,qy)+1.6 or maxy0<min(py,qy)-1.6: continue
                        us,vs=(px-py)*width*.5,(px+py)*height*.5
                        du,dv=(qx-qy)*width*.5-us,(qx+qy)*height*.5-vs
                        dx,dy=u-us,v-vs
                        t=clip((dx*du+dy*dv)/(du*du+dv*dv))
                        dist=np.hypot(dx-t*du+jitter*width*.42,dy-t*dv+jitter*height*.41)
                        radius=(w+(w1-w)*t)*.60
                        end=(1-.85*t**3) if i==last else 1
                        body=np.exp(-(dist/radius)**2)*power*end*edge_fade*clip(.75+.49*mid)
                        halo=np.exp(-(dist/(radius*3.55+2.5))**2)*power*end*edge_fade
                        np.maximum(core_all,body,out=core_all)
                        np.maximum(halo_all,halo,out=halo_all)
                color=color*(1-halo_all[...,None]*.30)+np.array(molten['halo'])*halo_all[...,None]*.30
                color=color*(1-core_all[...,None])+np.array(molten['core'])*core_all[...,None]
                glow_alpha[:]=halo_all*.28+core_all*.53
            else:
                for px,py,qx,qy,w in molten['lines']:
                    if np.min(x)>max(px,qx)+2 or np.max(x)<min(px,qx)-2 or np.min(y)>max(py,qy)+2 or np.max(y)<min(py,qy)-2: continue
                    a,b=qx-px,qy-py
                    t=clip(((x-px)*a+(y-py)*b)/(a*a+b*b))
                    d=np.hypot(x-px-a*t+.095*np.sin(t*70)+.08*mid,y-py-b*t+.115*np.sin(t*86)+.09*chips)
                    halo=np.exp(-(d/(w*4.8))**2)*.45
                    core=np.exp(-(d/w)**2)*clip(.76+.36*chips)
                    color=color*(1-halo[...,None])+np.array(molten['halo'])*halo[...,None]
                    color=color*(1-core[...,None])+np.array(molten['core'])*core[...,None]
                    np.maximum(glow_alpha,halo*.48+core*.63,out=glow_alpha)
    edge=np.minimum.reduce([x,y,size-x,size-y])
    exterior=edge<0
    if theme.get('wallFoot'):
        foot=theme['wallFoot']
        undulation=foot['warp']*surface(x+17,y-23,1.16)
        offset=np.maximum(0,edge-foot['centre']-undulation)
        contact=clip(1-offset/foot['width'])**1.6
        color*=1-(foot['darkening']*contact*(~exterior))[...,None]
    color*=np.where(exterior,1,.69+.31*clip(ao/1.7))[...,None]
    if exterior.any() and refined:
        depth=modern['edgeDepth']
        extent=clip((edge+depth)/depth)
        outer=outside+(color-outside)*extent[...,None]**2*.42
        mist=np.array(refined['haze'])
        valley=clip(1-extent)*refined['hazeStrength']
        outer=outer*(1-valley[...,None])+valley[...,None]*mist
        skirt=refined.get('wallSkirt')
        if skirt:
            px,py=(x-y)*width/2,(x+y)*height/2
            f0,f1,f2=skirt['scales']
            a0,a1,a2=skirt['amplitude']
            tooth=gradient_at(px/f0-5.7,py/f0+9.1)
            knoll=gradient_at(px/f1+3.7,py/f1-13.2)
            broadstone=gradient_at(px/f2-.36,py/f2+1.13)
            upland=(tooth*a0+knoll*a1+broadstone*a2)*(.68+.32*extent)
            weather=clip(1+edge/(depth*.56))*clip(.59+1.42*knoll+.78*broadstone)
            outer+=upland[...,None]
            outer-=weather[...,None]*np.array(skirt['dark'])
            outer=outer*(1-skirt['hazeNudge']*.15)+mist*(skirt['hazeNudge']*.15)
        else:
            grain=(5*surface(x+72,y-42,.34)+3*chips)*extent
            outer+=grain[...,None]
        color[exterior]=outer[exterior]
    elif exterior.any() and modern:
        extent=clip((edge+modern.get('edgeDepth',10)+.8)/modern.get('edgeDepth',10))
        landform=noise(x+y*.16,y-x*.20,.20)
        ridge=noise(x*.54+y*.31,y*1.68+2.3*landform,1.20)
        rib=np.sin((x-y*.7)*.73+landform*2.2)
        detail=(30*landform+24*ridge+11*rib+7*chips)
        mass=clip(.6+landform*.82+ridge*.47)
        beyond=outside+(color-outside)*extent[...,None]**1.1
        beyond+=modern.get("edgeLift",0)*extent[...,None]
        beyond+=((detail-19*mass)*extent**.42*modern.get("edgeContrast",1))[...,None]
        color[exterior]=beyond[exterior]
    elif exterior.any():
        extent=clip((edge+4.1)/3.9)
        distant=outside+(color-outside)*extent[...,None]**.88
        distant+= ((chips+mid)*5*extent)[...,None]
        color[exterior]=distant[exterior]
    return np.uint8(np.clip(color,0,255))

bake_ground=theme_ground if theme else tiger_ground

keys=[tuple(map(int,k.split('_'))) for k in ground['chunks']]
minx,miny=np.min(keys,axis=0)*chunk
maxx,maxy=(np.max(keys,axis=0)+1)*chunk
canvas=Image.new('RGB',(maxx-minx,maxy-miny))
glow_keys=[]
for cx,cy in keys:
    xx,yy=np.meshgrid(np.arange(chunk)+cx*chunk-ox+.5,np.arange(chunk)+cy*chunk-oy+.5)
    canvas.paste(Image.fromarray(bake_ground(xx/width+yy/height,yy/height-xx/width)),(cx*chunk-minx,cy*chunk-miny))
    if glow_alpha is not None and np.max(glow_alpha)>.05:
        rgba=np.empty((chunk,chunk,4),dtype=np.uint8)
        rgba[:,:,:3]=theme['mineral']['core']
        rgba[:,:,3]=np.uint8(255*clip(glow_alpha))
        Image.fromarray(rgba).save(out/f'{kit}_glow_{cx}_{cy}.png',optimize=True)
        glow_keys.append(f'{cx}_{cy}')
draw=ImageDraw.Draw(canvas,'RGBA')
def project(x,y):
    return (ox-minx+(x-y)*width/2,oy-miny+(x+y)*height/2)
def landscape():
    names=refined.get('backdrop',[])
    if not names:return
    art={key:Image.open(out/f'{kit}_{key}.png').convert('RGBA') for key in names}
    choices=random.Random(45173)
    draws=[]
    depth=modern['edgeDepth']
    across_jitter,depth_jitter,min_scale,max_scale=refined.get('backdropWander',[.23,.8,.89,1.15])
    for side in range(4):
        for row,(away,separation,scale) in enumerate(refined['backdropRows']):
            for lane in range(-separation,size+separation,separation):
                across=lane+choices.uniform(-across_jitter,across_jitter)*separation
                pad=away+choices.uniform(-depth_jitter,depth_jitter)
                x,y=[(across,-pad),(-pad,across),(across,size+pad),(size+pad,across)][side]
                key=names[(row+side+int(lane/separation))%len(names)] if side<2 or refined.get('nearBackdropFade') else names[0]
                draws.append((x+y,key,x,y,pad,scale*choices.uniform(min_scale,max_scale),side>=2))
    for _,key,x,y,pad,scale,near in sorted(draws):
        stamp=art[key]
        iw,ih,px,py,_=meta[key]
        stamp=stamp.resize((round(iw*scale),round(ih*scale)),Image.Resampling.LANCZOS)
        alpha=stamp.getchannel('A')
        fog=max(0,min(.83,pad/depth*.64))
        if not near:
            fog*=refined.get('farFogMix',1)
        base=stamp.convert('RGB')
        if not near and refined.get('farRockLift'):
            k=refined['farRockLift']
            base=Image.fromarray(np.uint8(np.clip(np.asarray(base,dtype=np.float32)+(0.78*k,.93*k,k),0,255)))
        rgb=Image.blend(base,Image.new('RGB',stamp.size,tuple(refined['haze'])),fog)
        alpha=alpha.point(lambda a:round(a*(1-fog*.66)))
        u,v=project(x,y)
        ox1,oy1=round(u-px*scale),round(v-py*scale)
        ax,ay=np.meshgrid(np.arange(stamp.width)+ox1-ox+minx+.5,np.arange(stamp.height)+oy1-oy+miny+.5)
        wx,wy=ax/width+ay/height,ay/height-ax/width
        minimum=np.minimum.reduce([wx,wy,size-wx,size-wy])
        border=clip(-minimum*2)
        if near and refined.get('nearBackdropFade'):
            border*=clip(1+minimum/refined['nearBackdropFade'])**.72
        alpha=Image.fromarray(np.uint8(np.asarray(alpha)*border))
        canvas.paste(rgb,(ox1,oy1),alpha)

def shadow_stamps():
    shadow=refined.get('casts')
    if not shadow:return
    shade=Image.new('L',canvas.size)
    pen=ImageDraw.Draw(shade)
    vector=shadow.get('direction',modern['sun']['direction'])
    norm=math.hypot(vector[0],vector[1])
    ux,uy=vector[0]/norm,vector[1]/norm
    stretch=shadow['length']
    items=list(shadow.get('wallFeature',[]))
    names=shadow.get('pieces',{})
    for placement,x,y,parts,_,_ in spec['art']['clusters']:
        if placement!='fixed':continue
        x=x if x>=0 else size+x
        y=y if y>=0 else size+y
        for name,dx,dy in parts:
            if name in names:
                items.append((x+dx,y+dy,*names[name]))
    for edge in shadow.get('walls',[]):
        along,wide,deep,h=edge
        for at in np.arange(wide/2,size,wide):
            items.append((at,.55,wide,deep,h) if along=='x' else (.55,at,deep,wide,h))
    for x,y,w,d,h in items:
        offset=h*stretch
        points=[project(x+dx*w*.5+ux*offset*t,y+dy*d*.5+uy*offset*t) for dx in (-1,1) for dy in (-1,1) for t in (0,1)]
        pen.polygon([points[i] for i in ConvexHull(points).vertices],fill=shadow['strength'])
        p,q=project(x,y)
        pen.ellipse((p-w*width*.21,q-d*height*.24,p+w*width*.21,q+d*height*.24),fill=shadow['contact'])
    canvas.paste(tuple(shadow['ink']),(0,0,canvas.width,canvas.height),shade.filter(ImageFilter.GaussianBlur(shadow['blur'])))

if refined:
    landscape()
    shadow_stamps()
    fracture_fan=refined.get('fractureFan')
    if fracture_fan:
        sx,sy=fracture_fan['shift']
        for seam in fracture_fan['seams']:
            for (x,y,a),(u,v,b) in zip(seam,seam[1:]):
                p,q=project(x,y),project(u,v)
                w=max(1,round((a+b)*.5))
                paired=(project(x+sx,y-sy),project(u+sx,v-sy))
                draw.line(paired,fill=(*fracture_fan['light'],142),width=w+1)
                draw.line((p,q),fill=(*fracture_fan['face'],228),width=w+1)
                draw.line((p,q),fill=(*fracture_fan['dark'],216),width=max(1,w-1))
talus=Image.open(out/(f'{kit}_'+(theme['wallFoot'].get('talus','joint_scree') if theme and theme.get('wallFoot') else 'wall_corner_outer')+'.png')).convert('RGBA')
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
    if edge>rand.uniform(1,5) and rand.random()>(.025 if theme and theme['mode']=='snow' else .07): continue
    if any(((x-px)/rx)**2+((y-py)/ry)**2<1.3 for px,py,rx,ry in pools): continue
    u,v=project(x,y)
    r=rand.uniform(.7,3.2)
    draw.polygon([(u-r,v),(u,v-r*.57),(u+r,v),(u+.3*r,v+r*.46)],fill=(28,27,26,135))
    draw.line([(u-r,v),(u,v-r*.57),(u+r*.45,v-r*.24)],fill=(178,168,144,125))
for x,y in ([] if theme else [(33,26),(36,31),(30,35),(27,4),(26,5),(53,53),(11,24),(40,41)]):
    for j in range(4):
        dx=rand.uniform(-.06,.06)+j*.115
        length=rand.uniform(.72,1.6)
        pts=[project(x+dx+t*.32+t*t*.17,y+t*length) for t in np.linspace(0,1,18)]
        draw.line([(u+1,v+1) for u,v in pts],fill=(169,153,124,138),width=3)
        draw.line(pts,fill=(20,20,23,215),width=2)
for x,y in ([] if theme else [(34,28),(9,25),(50,54)]):
    for i in range(280):
        t=rand.random()
        u,v=project(x+.64*math.sin(t*2)+rand.gauss(0,.15),y+t*3.2+rand.gauss(0,.19))
        r=rand.uniform(1,7)*(1-.55*t)
        draw.ellipse((u-r,v-r*.43,u+r,v+r*.43),fill=(42,24,24,rand.randint(14,53)))
if refined and refined.get('workedPaving'):
    for key,x,y in refined['workedPaving'].get('fixedStamps',[]):
        iw,ih,px,py,_=meta[key]
        with Image.open(out/f'{kit}_{key}.png') as art:
            stamp=art.convert('RGBA').resize((round(iw),round(ih)),Image.Resampling.LANCZOS)
        u,v=project(x,y)
        canvas.paste(stamp,(round(u-px),round(v-py)),stamp.getchannel('A'))
if theme and (out/f'{kit}_barleypatch.png').is_file():
    grass=Image.open(out/f'{kit}_barleypatch.png').convert('RGBA')
    for i in range(530):
        x,y=rand.uniform(.5,size-.5),rand.uniform(.5,size-.5)
        mixing=math.sin(x*.64+math.sin(y*.49)*2.4)+.63*math.cos(y*.72)
        if mixing < rand.uniform(-.82,1) or any(float(path_distance(np.array(x),np.array(y),route))<1.1 for route in theme.get('paths',[])): continue
        if refined and refined.get('cropStampsOnly'):
            inside=False
            for cx,cy,rx,ry,angle,_ in theme['furrowBeds']:
                c,s=math.cos(math.radians(angle)),math.sin(math.radians(angle))
                dx,dy=x-cx,y-cy
                along,across=(dx*c-dy*s)/rx,(dx*s+dy*c)/ry
                inside|=abs(along)**5+abs(across)**5<.89
            if not inside:continue
        u,v=project(x,y)
        r=rand.uniform(.20,.63)
        stamp=grass.resize((round(grass.width*r),round(grass.height*r)),Image.Resampling.LANCZOS)
        alpha=stamp.getchannel('A').point(lambda a:round(a*.76))
        canvas.paste(stamp.convert('RGB'),(round(u-stamp.width*.5),round(v-stamp.height*.74)),alpha)
if theme and theme['mode'] in ('dirt','moss','snow'):
    kind=theme['mode']
    for i in range(13000):
        x,y=rand.uniform(.5,size-.5),rand.uniform(.5,size-.5)
        density=.48+.49*math.sin(x*.61+math.sin(y*.52)*3)+.24*math.cos(y*.62)
        if rand.random()>density*.62 or any(math.hypot(x-cx,y-cy)<2.2 for cx,cy,*_ in pools): continue
        if any(float(path_distance(np.array(x),np.array(y),route))<.8 for route in theme.get('paths',[])) and rand.random()<.92: continue
        u,v=project(x,y)
        r=rand.uniform(.7,2.1)
        if kind=='snow':
            draw.line((u,v,u+2.8*r,v-.55*r),fill=(171,192,210,rand.randint(5,42)),width=1)
        else:
            dye=tuple(theme['detail'])
            draw.line((u,v,u+r*.72,v-r*1.6),fill=(*dye,rand.randint(42,139)),width=1)
            draw.line((u,v,u-r*.59,v-r*.65),fill=(*dye,rand.randint(25,93)),width=1)
for cx,cy in keys:
    u,v=cx*chunk-minx,cy*chunk-miny
    image=canvas.crop((u,v,u+chunk,v+chunk))
    if refined and refined.get('outerGrain'):
        gain,coarse,fine=refined['outerGrain']
        ex,ey=np.meshgrid(np.arange(chunk,dtype=np.float32)+cx*chunk-ox,np.arange(chunk,dtype=np.float32)+cy*chunk-oy)
        wx,wy=ex/width+ey/height,ey/height-ex/width
        outside=clip(-np.minimum.reduce([wx,wy,size-wx,size-wy])*.32)
        if np.any(outside):
            tooth=.8*noise(ex/coarse+31,ey/coarse+72,1)+.2*noise(ex/fine+88,ey/fine+42,1)
            values=np.asarray(image,dtype=np.float32)
            image=Image.fromarray(np.uint8(np.clip(values+(tooth*outside*gain)[:,:,None],0,255)))
    image.save(out/f'{kit}_ground_{cx}_{cy}.jpg',quality=94,subsampling=0)

u,v=np.meshgrid(np.linspace(-1,1,width*2),np.linspace(-1,1,height*2))
falloff=np.hypot(u,v)
roughness=noise(u+19,v+11,17)
alpha=np.uint8(201*clip(1-falloff+.05*roughness)**1.4)
contact=np.empty((height*2,width*2,4),dtype=np.uint8)
contact[:,:,:3]=(4,7,9)
contact[:,:,3]=alpha
Image.fromarray(contact).save(out/f'{kit}_contact.png')

if 'brazier' in meta:
    base=Image.open(Path(sys.argv[2]) if len(sys.argv)>2 else out/f'{kit}_brazier.png').convert('RGBA')
    w,h,ax,ay,layer=meta['brazier']
scale=width/math.sqrt(2)*2
rim=ay*2-scale*.866*1.20 if 'brazier' in meta else 0
top=math.ceil(scale*.98)
for frame in range(8 if 'brazier' in meta else 0):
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
    img.save(out/f'{kit}_{key}.png')
    meta[key]=[w,h+top/2,ax,ay+top/2,layer]
if theme and 'ARENA_BACKGROUND' not in source:
    source+='\nexport const ARENA_BACKGROUND = '+json.dumps('rgb('+','.join(map(str,theme['outside']))+')')+';\n'
if theme and 'ARENA_AIR' not in source:
    air=theme.get('air',{'snow':'snow','moss':'mist'}.get(theme['mode'],'still'))
    source+='\nexport const ARENA_AIR = '+json.dumps(air)+';\n'
if glow_keys:
    source=re.sub(r'\nexport const ARENA_GLOW = .*?;\n','\n',source)
    source+='\nexport const ARENA_GLOW = '+json.dumps(dict(chunk=chunk,ox=ox,oy=oy,chunks=glow_keys),separators=(',',':'))+';\n'
atlas.write_text(re.sub(r'(?<=number\]> = ).*?;',lambda m:json.dumps(meta,separators=(',',':'))+';',source,count=1),encoding='utf8',newline='\n')
