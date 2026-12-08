import bpy
import json
import math
import random
from pathlib import Path
from mathutils import Vector
from mathutils.noise import noise_vector

def fall_mesh(cfg,api,materials,wall,wallverts,n,step,last,p):
    fall=cfg['waterfall']
    mesh,shale,strand=api['mesh'],api['shale'],api['strand']
    stage=fall['side']
    half=fall['half']
    at=fall['at']-.5
    first,lastcol=int((at-half)/last*n),int((at+half)/last*n)
    rim=fall['face']
    snow=materials['snow']
    ice=materials[fall['material']]
    pale=materials[fall['bright']]
    surface=[]
    mat=[]
    faces=[]
    for col in range(first,lastcol+1):
        x=last*col/n
        edge=(x-at)/half
        envelope=1-min(1,abs(edge))**1.75
        salt=math.sin(9*x)+.49*math.sin(27*x)
        for row in range(rim):
            q=wallverts[col*step+row]
            foot=(1-row/(rim-1))**4
            bulge=fall['flowDepth']*(.42+.58*envelope)+fall['pillowDepth']*(.31*salt+.19*math.sin(31*x+row*.27))*(1-foot)
            y=q[1]-.035-bulge-foot*(.38+math.sin(edge*4)*.13)
            z=q[2]-.011*(1-envelope)*((row*17+col)%11)
            surface.append((q[0],y,z))
            if row and col>first:
                idx=len(surface)-1
                faces.append((idx-rim-1,idx-rim,idx,idx-1))
                mat.append(2 if envelope<.15+.07*math.sin(row*.48) or row>=rim-2 else 0)
    flow=mesh('Frozen runnel conforming to alpine rock and lip',surface,faces,ice,True)
    flow.data.materials.append(pale);flow.data.materials.append(snow)
    for f,m in zip(flow.data.polygons,mat):f.material_index=m
    sol=flow.modifiers.new('Frozen thickness','SOLIDIFY');sol.thickness=fall['pillowDepth'];sol.offset=1
    bpy.context.view_layer.objects.active=flow
    bpy.ops.object.modifier_apply(modifier=sol.name)
    for i in range(12):
        x=at+half*(-.90+i*.163)
        col=round(x/last*n)
        j=rim-4-(i*7)%5
        if col<first or col>lastcol:continue
        v=Vector(surface[(col-first)*rim+j])
        strand('Icicle attached to frozen ledge',[v,v+Vector((.012,.028,-.18)),v+Vector((.026,.084,-(.25+(i*11%8)*.067)))],.022+((i*7)%6)*.006,pale)
    for i in range(15):
        theta=math.tau*i/15+.16*math.sin(i*13)
        x=at+fall['poolWidth']*.75*math.cos(theta)
        d=-.78-fall['poolLength']*(.54+.65*math.sin(theta))
        radius=.09+(i*13%11)*.018
        shale('Banked frozen plunge pool rubble',p(stage,x,d,.018),(radius*.70,radius*1.18,radius*.55),i*18,2,snow if i%4 else ice)


def divided_detail(api,cfg,materials,side,vertices,n,step,last,outward,tangent,position):
    style=cfg['division']
    mesh,shale,strand=api['mesh'],api['shale'],api['strand']
    stone,paper,rope,ink,glow=[materials[name] for name in style['seal']]
    glass=[materials[name] for name in style['glass']]
    east=materials[style['eastern'][1]]
    rng=random.Random(cfg['seed']+2177*side)
    up=Vector((0,0,1))

    def front(u,z):
        k=max(0,min(n,round(u*n/last)))
        stack=vertices[k*step:k*step+next(i for i,h in enumerate(cfg['rings']) if h[0]>=1)+1]
        for a,b in zip(stack,stack[1:]):
            if a[2]<=z<=b[2]:
                return Vector(a).lerp(Vector(b),(z-a[2])/max(.001,b[2]-a[2]))
        return Vector(stack[-1])

    def charm(u,z,w,h,away,crease):
        pin=front(u,z)-outward*away
        verts=[pin-tangent*w*.48,pin+tangent*w*.53,pin+tangent*w*.34-up*h-outward*crease,pin-tangent*w*.53-up*(h*.91)+outward*crease]
        ob=mesh('Folded seal paper on braided cord',verts,[(0,1,2,3)],paper,False)
        m=ob.modifiers.new('Paper edge thickness','SOLIDIFY');m.thickness=.009
        mark=pin+up*(-h*.28)-outward*.012
        strand('Abstract mineral ink stroke',[mark-tangent*w*.14,mark+tangent*w*.17-up*h*.13,mark-tangent*w*.12-up*h*.35],.010,ink)

    if side in style['westSides']:
        arcs=style['westArch'] if side==0 else [(7.9,14.45),(20.5,27.8),(35.4,42.0),(47,53.7)]
        for k,(start,end) in enumerate(arcs):
            top=1.37+k%2*.28
            for u in (start,end):
                root=front(u,.18)+outward*.21
                shale('Load bearing fractured western buttress',root+up*.68,(.38,.41,.94),110+k+side,3,stone)
                hinge=front(u,top)-outward*.14
                strand('Stone anchored ferrule',[hinge+outward*.34,hinge-outward*.09],.092,stone)
            for layer in (0,1):
                def cable(t):
                    u=start+(end-start)*t
                    height=top+layer*.21-.42*(1-(t*2-1)**2)
                    return front(u,height)-outward*(.18+.034*layer)
                strand('Braided sealing rope embedded at both ferrules',[cable(j/16) for j in range(17)],.049-layer*.012,rope)
            for j in range(4):
                t=.18+j*.212
                u=start+(end-start)*t
                height=top-.42*(1-(2*t-1)**2)
                charm(u,height,.28+rng.random()*.10,.40+rng.random()*.18,.194,.045+rng.random()*.04)

    def shard(u,z,span,width,tilt,reach,j):
        root=front(u,z)+outward*.24
        direction=(up-outward*reach+tangent*tilt).normalized()
        axis1=direction.cross(outward).normalized()
        axis2=direction.cross(axis1).normalized()
        verts=[]
        sides=5+j%2
        phase=rng.uniform(.03,1.25)
        for r,(h,thick) in enumerate(((0,.66),(.23,1),(.73,.71))):
            for k in range(sides):
                a=phase+math.tau*k/sides
                v=(axis1*math.cos(a)+axis2*math.sin(a))*width*thick*(.88+.22*math.sin(a*3+j))
                verts.append(root+direction*(span*h)+v)
        verts.append(root+direction*span+axis1*width*.22)
        faces=[tuple(range(sides-1,-1,-1))]
        for r in range(2):
            for k in range(sides):
                v=r*sides+k; w=r*sides+(k+1)%sides
                faces.append((v,w,w+sides,v+sides))
        faces.extend((sides*2+k,sides*2+(k+1)%sides,3*sides) for k in range(sides))
        ob=mesh('Sharp crystals split outward from stone',verts,faces,glass[0],False)
        for m in glass[1:]:ob.data.materials.append(m)
        for f in ob.data.polygons:
            f.material_index=2 if f.index%11==j%11 else (1 if f.index%4==1 else 0)
        shale('Dark blister roots into host rock',root+outward*.05,(width*.79,width*.74,width*.42),95+j,2,east)

    if side in style['crystalSides']:
        spans={0:(style['at']+.95,last-1.6),1:(2,last-1.8),2:(1.8,last-style['at']-1.35)}
        lo,hi=spans[side]
        stations=style['crystalCounts'][side]
        for i in range(stations):
            u=lo+(hi-lo)*(i+.55)/stations+rng.uniform(-.6,.6)
            z=rng.uniform(.22,1.43) if side else rng.uniform(.24,2.5)
            for j in range(2+(i%3==0)):
                shard(u+j*.24,z,.26+rng.random()*(.57 if side else .99),.12+rng.random()*.19,rng.uniform(-.78,.78),rng.uniform(.37,.83),i*3+j)
        if side==0:
            u=style['featureCrystal']-.5
            for i in range(16):
                spread=(i-7)*.32
                z=.27+i%4*.47
                h=(.69+1.1*(1-abs(spread)/3.1)+rng.random()*.37)
                shard(u+spread,z,min(style['highest'],h),.22+rng.random()*.25,rng.uniform(-.77,.82),.62+rng.random()*.40,i+60)

    if side in style['sealPost']:
        u=style['at']-.5 if side==0 else last-style['at']+.5
        height=style['postHeight'][side//2]
        depth=style['postDepth']
        dark=materials['shale_dark']
        base=position(side,u,-cfg['toeDepth']-.20,-.085)
        shale('Seal post foot mortised into ground',base,(.65,.48,.28),11+side,3,dark)
        axes=[(-.46,-.04),(-.19,-.41),(.24,-.39),(.46,-.05),(.33,.35),(-.33,.35)]
        def ring(z,k,dx):
            p=front(u,z)-outward*depth+tangent*dx
            return [p+tangent*x*k+outward*y*k for x,y in axes]
        verts=[]
        for z,k,dx in ((.06,1.08,0),(.29,.94,0),(.45,.79,-.05),(height*.74,.74,.023),(height*.88,.91,.025),(height,.64,.06)):
            verts.extend(ring(z,k,dx))
        faces=[tuple(range(5,-1,-1))]
        for j in range(5):
            for k in range(6):
                a=6*j+k;b=6*j+(k+1)%6
                faces.append((a,b,b+6,a+6))
        faces.append(tuple(range(30,36)))
        mesh('Ritual endpoint stone framed by adjoining cliff',verts,faces,stone,False)
        if side==2 and style.get('cap'):
            breadth,back,raise_by,lap=style['cap']
            postcol=round(u*n/last)
            crest=next(i for i,h in enumerate(cfg['rings']) if h[0]>=1)
            base=Vector(vertices[postcol*step+crest])
            rear=Vector(vertices[postcol*step+crest+2])
            floor=[base-tangent*breadth-outward*.19-up*lap,base+tangent*breadth*.93-outward*.19-up*lap,
                rear+tangent*breadth*.66+outward*back-up*.15,rear-tangent*breadth*.89+outward*back-up*.15]
            top=[base-tangent*breadth*.74-outward*.14+up*raise_by,base+tangent*breadth*.77-outward*.12+up*(raise_by*.83),
                rear+tangent*breadth*.51+outward*(back*.75)+up*.08,rear-tangent*breadth*.64+outward*(back*.79)+up*.09]
            mesh('Capstone binding the ritual endpoint over the ridge',floor+top,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],stone,False)
            for i in (-1,1):
                t=.5+i*.24
                A=top[0].lerp(top[1],t); B=top[3].lerp(top[2],t); C=floor[3].lerp(floor[2],t)
                strand('Seal binding crossing the crest down to an embedded socket',[A-outward*.03,A+up*.036,A.lerp(B,.55)+up*.035,B+up*.017,C+outward*.028,C-outward*.14-up*.14],.032,rope)
        for i in range(3):
            z=.48+i*.14
            loop=ring(z,.91,-.02)
            strand('Wrapped joint where ritual cord meets plinth',loop+loop[:1],.037,rope)
        for sign in (-1,1):
            charm(u+sign*.32,height*.67,.28,.53,depth+.31,.07)
        foot=front(u,.10)-outward*(depth+.32)
        mark=foot+up*.37
        strand('Subtle cold seal inlay',[mark-tangent*.16,mark+up*.25,mark+tangent*.16,mark-up*.25,mark-tangent*.16],.019,glow)


def vein_inlays(api,setting,materials,side,verts,n,step,last,outward):
    paths=setting['sides'][side]
    if not paths: return
    outward=Vector(outward)
    look=outward if side in (1,2) else -outward
    edge,body,lit,shoulder=(materials[name] for name in setting['materials'])
    strengths=setting['levels']
    colors=[]
    for level,intensity in enumerate(strengths):
        m=lit.copy();m.name=f'Frosted mineral fracture {level}'
        bs=m.node_tree.nodes.get('Principled BSDF')
        bs.inputs['Emission Color'].default_value=(.038,.31,.63,1)
        bs.inputs['Emission Strength'].default_value=intensity
        bs.inputs['Roughness'].default_value=.68
        colors.append(m)

    def rock_face(u,z):
        at=max(0,min(n-1e-5,u*n/last))
        col=math.floor(at); mix=at-col
        ring=[Vector(verts[col*step+i]).lerp(Vector(verts[(col+1)*step+i]),mix) for i in range(step)]
        top=max(ring,key=lambda p:p.z)
        z=min(z,top.z-.028)
        matches=[a.lerp(b,(z-a.z)/(b.z-a.z)) for a,b in zip(ring,ring[1:]) if abs(a.z-b.z)>.0001 and min(a.z,b.z)<=z<=max(a.z,b.z)]
        return max(matches,key=lambda p:p.dot(look)) if matches else top

    stage=api['mesh']
    for lane,(level,path) in enumerate(paths):
        trace=[]
        for (a,z,wa),(b,v,wb) in zip(path,path[1:]):
            count=max(2,math.ceil(math.hypot(b-a,v-z)/setting['samples']))
            for i in range(count):
                t=i/count
                u=a+(b-a)*t
                h=z+(v-z)*t
                j0,j1,j2=setting['jitter']
                lift=math.sin(t*math.pi)*(j0*math.sin(u*j2+lane)+j1*math.sin(u*5.7+lane*.23))
                trace.append((u,h+lift,wa+(wb-wa)*t))
        trace.append(tuple(path[-1]))
        for order,(alpha,m) in enumerate(((1.35,shoulder),(.92,edge),(.64,body),(.28,colors[level]))):
            points=[]
            for i,(u,z,w) in enumerate(trace):
                a,b=trace[max(0,i-1)],trace[min(len(trace)-1,i+1)]
                du,dz=b[0]-a[0],b[1]-a[1]
                mag=max(.001,math.hypot(du,dz))
                half=w*alpha*(.91+.13*math.sin(u*12.7+lane))
                for sign in (-1,1):
                    point=rock_face(u-sign*half*dz/mag,z+sign*half*du/mag)
                    points.append(point+look*(setting['offset']+.006*order))
            faces=[(i,i+1,i+3,i+2) for i in range(0,len(points)-2,2)]
            stage('Cleavage inlay conforming to the connected wall face',points,faces,m,False)


def rooted_grove(api,cfg,materials,vertices,n,step,last,p):
    g=cfg['grove']
    side=g['side']
    at=g['at']-.5
    rng=random.Random(g['seed'])
    mesh=api['mesh']
    bark=[materials[k] for k in g['bark']]
    leaves=[materials[k] for k in g['leaves']]
    h=g['height']
    spread=g['spread']
    back=g['backRing']
    def surface(u,j):
        t=max(0,min(n,u*n/last))
        a=min(n-1,int(t))
        return Vector(vertices[a*step+j]).lerp(Vector(vertices[(a+1)*step+j]),t-a)
    def sweep(name,knots,rad,band):
        out=[]
        radii=[]
        for k in range(len(knots)-1):
            before=knots[max(0,k-1)]
            start,end=knots[k:k+2]
            after=knots[min(k+2,len(knots)-1)]
            for j in range(7):
                t=j/7
                out.append(.5*((2*start)+(-before+end)*t+(2*before-5*start+4*end-after)*t*t+(-before+3*start-3*end+after)*t*t*t))
                radii.append(rad[k]*(1-t)+rad[k+1]*t)
        out.append(knots[-1]);radii.append(rad[-1])
        vs=[]
        for k,(q,r) in enumerate(zip(out,radii)):
            dz=(out[min(k+1,len(out)-1)]-out[max(0,k-1)]).normalized()
            dx=dz.cross(Vector((0,1,0))).normalized()
            dy=dz.cross(dx)
            for j in range(band):
                a=math.tau*j/band
                scale=1+.13*math.cos(7*a+.08*k)+.08*math.sin(11*a-.12*k)+.051*math.cos(3*a+.17*k)
                vs.append(q+r*scale*(math.cos(a)*dx+math.sin(a)*dy))
        fs=[(k*band+j,k*band+(j+1)%band,(k+1)*band+(j+1)%band,(k+1)*band+j) for k in range(len(out)-1) for j in range(band)]
        fs += [tuple(range(band-1,-1,-1)),tuple(range(len(vs)-band,len(vs)))]
        ob=mesh(name,vs,fs,bark[0],True)
        for m in bark[1:]:ob.data.materials.append(m)
        for face in ob.data.polygons:
            j=face.index%band
            if j%7==1:face.material_index=2
            elif j%4==0:face.material_index=1
    root=surface(at,back)+Vector((0,.15,-.23))
    def q(dx,dy,z):return root+Vector((dx,dy,z))
    bole=[q(0,0,-.23),q(.22,-.15,1.12),q(-.25,.25,2.31),q(-.37,.14,3.72),q(.09,.22,5.16),q(-.39,.62,6.65),q(.29,.98,h)]
    sweep('Fluted katsura heartwood',bole,[1.01,.85,.68,.55,.38,.24,.042],35)
    for i,dx in enumerate(g['rootRuns']):
        end=at+dx
        r=.38+rng.random()*.22
        sign=1 if dx>0 else -1
        path=[q(dx*.105,-.10,.68)]
        rs=[r]
        for j in range(back,1,-1):
            t=(back-j)/(back-2)
            run=at+dx*(.19+.81*t)+sign*g['rootCurl']*math.sin(math.pi*t)*math.sin(t*6.7+i*.2)
            width=r*(.82-.70*t)
            q0=surface(run,j)
            hit=q0+Vector((0,-width*.32,width*(.42 if j>=back-2 else .07)))
            path.append(hit);rs.append(width)
        path.append(Vector(p(side,end+(i%2-.5)*.49,-.67,-.035)));rs.append(.018)
        sweep('Load bearing root over mossy ledges',path,rs,21)
        start=back-7
        twig=[]
        ts=[]
        for j in range(start,2,-1):
            t=(start-j)/(start-3)
            u=at+dx*(.19+.81*(back-j)/(back-2))+sign*(.28+.58*t)
            width=r*(.29-.23*t)
            twig.append(surface(u,j)+Vector((0,-.036-width*.32,.027)))
            ts.append(width)
        twig.insert(0,path[back-start+1]);ts.insert(0,r*.34)
        sweep('Dividing root tucked into fractured stone',twig,ts,15)
    crowns=[]
    for i in range(9):
        a=i*2.399
        scale=(.47+.49*rng.random())*spread
        x=math.cos(a)*scale
        y=math.sin(a)*scale*.77
        base=2+i%3
        v=bole[base]
        top=h*(.59+.33*rng.random())
        distal=q(x,y,top)
        elbow=v.lerp(distal,.58)+Vector((-.13,.12,-.48))
        sweep('Recurving split bough', [v,elbow,distal,q(x*1.15,y*1.12,top+.62)],[.42-.045*(base-2),.26,.13,.044],22)
        crowns.append((distal,.94))
        for j in range(3):
            angle=a+(j-1)*1.03
            f=q(x+1.61*math.cos(angle),y+1.43*math.sin(angle),top+.96+(.68*rng.random()))
            m=elbow.lerp(f,.66)+Vector((0,.1,-.29))
            sweep('Twig taper merging into crown',[elbow,m,f],[.13,.083,.012],12)
            crowns.append((f,.73))
    crowns.append((bole[-1],1.12))
    batches=[([],[]) for _ in leaves]
    for i,(c,scale) in enumerate(crowns):
        for j in range(88):
            ang=j*2.399+.17*i
            r=(j/87)**.56*scale
            u=c+Vector((math.cos(ang)*r*1.66,math.sin(ang)*r*1.52,math.sin(j*1.23)*(.24+.51*r)-.44*r))
            w=rng.uniform(.098,.255)
            a=rng.random()*math.tau
            vx=Vector((math.cos(a),math.sin(a),rng.uniform(-.55,.45)))*w
            vy=Vector((-math.sin(a),math.cos(a),rng.uniform(-.72,.28)))*w
            vs,fs=batches[(i+int(rng.random()*3.3))%len(leaves)]
            o=len(vs)
            vs.extend([u+dx*vx+dy*vy+Vector((0,0,zz*w)) for dx,dy,zz in ((0,-.21,.23),(-.45,-.52,.1),(-.83,-.28,.05),(-.77,.28,-.03),(0,1,-.31),(.77,.28,-.03),(.83,-.28,.05),(.45,-.52,.1),(0,.15,.21))])
            fs.extend((o+8,o+k,o+(k+1)%8) for k in range(8))
    for (vs,fs),mat in zip(batches,leaves):
        mesh('Fine folded katsura foliage',vs,fs,mat,False)

def fitted_split_stone(api,cfg,materials,rock,p):
    from mathutils.bvhtree import BVHTree
    g=cfg['splitStone']
    side,at=g['side'],g['at']-.5
    rng=random.Random(g['seed'])
    mesh=api['mesh']
    strand=api['strand']
    def point(u,d,z):return Vector(p(side,at+u,d,z))
    for sign,offset,h,width,skew in g['lips']:
        across,levels=38,40
        vs=[]
        fs=[]
        for j in range(levels):
            t=j/(levels-1)
            envelope=max(.085,(1-t**3.7)**.41)
            for k in range(across):
                a=math.tau*k/across
                u,d=math.cos(a),math.sin(a)
                sample=noise_vector(Vector((u*5.7+sign*12.5,d*4.2,t*8.8)))[0]
                ridge=(1+.13*sample+.073*math.sin(a*8+t*3.9)+.054*math.cos(18*t+3*a))*(1-.11*t)
                x=sign*offset+skew*t+u*width*.5*envelope*ridge+sign*.20*math.sin(t*6.2)
                gap=.81-.25*t+.11*math.cos(14*t+sign)+.09*sample
                x=sign*max(gap,x*sign)
                y=.91+d*(1.62-.42*t)*envelope*ridge+.22*math.sin(1.35*a+t*9.7)
                z=-cfg['embed']+h*t+.13*math.sin(t*22+6*a)*t*envelope
                y=max(-.49 if z>.32 else -.65,y)
                vs.append(point(x,y,z))
                if j:
                    a0=(j-1)*across+k
                    a1=(j-1)*across+(k+1)%across
                    fs.append((a0,a0+across,a1+across,a1))
        fs.extend([tuple(range(across-1,-1,-1)),tuple(range(len(vs)-across,len(vs)))])
        ob=mesh('Rooted shorn granite split face',vs,fs,rock[0],False)
        for m in rock[1:]:ob.data.materials.append(m)
        for face in ob.data.polygons:
            row=face.index//across
            col=face.index%across
            if row in (6,19,29) and math.sin(col*.81+row*.1)>.08:
                face.material_index=3
        tree=BVHTree.FromPolygons(vs,fs)
        for i,(xx,zz) in enumerate(((1.36,1.81),(1.52,2.14),(1.54,2.47),(1.68,2.77),(1.61,2.95))):
            pts=[]
            for j in range(6):
                t=j/5
                x=sign*(xx+.29*(t-.5)+.12*math.sin(t*4+i))
                z=zz+.13*math.sin(t*3.7+i)+.15*(t-.50)*(-1)**i
                hit,*_=tree.ray_cast(point(x,-4,z),Vector((0,1,0)),8)
                if hit is not None:pts.append(hit+Vector((0,-.018,0)))
            if len(pts)>1: strand('Worn mineral inlay at the cleft',pts,.015,materials['glyph'])
    left,right,depth=g['ledge']
    sill=[(left-.26,.18,-.30),(left,-.61,-.30),(right,-.60,-.30),(right+.58,.34,-.30),
          (right+.22,1.36,-.30),(left-.32,1.43,-.30),(left-.31,.15,.40),(left,-.47,.48),
          (.19,-.49,.69),(right,-.41,.55),(right+.32,.35,.33),(right,1.28,.49),(left-.11,1.32,.59)]
    fs=[(5,4,3,2,1,0),(0,1,7,6),(1,2,9,8,7),(2,3,10,9),(3,4,11,10),(4,5,12,11),
        (5,0,6,12),(6,7,8,12),(8,9,11,12),(9,10,11)]
    mesh('Exposed gneiss tongue clamps the embedded blade',[point(x,y+depth*.2,z) for x,y,z in sill],fs,rock[0],False)
    x,d,z,w,th,h,ang=g['blade']
    api['kit_shape'](['sealed_relic',*point(x,d,z),w,th,h,ang,'silver'],materials,g['seed'])
    floor_points=[g['mouth'],[-.07,-.42,.31],[.10,-.57,.15],[.07,-.55,-.03]]
    strand('Main rupture meets the first joint of the floor', [point(*p0) for p0 in floor_points],.045,rock[2])
    for x0,d0,z0 in [[-.73,-.52,.09],[.59,-.55,.1],[-1.39,-.21,.14],[1.49,-.34,.076]]:
        api['shale']('Rooted spall',point(x0,d0,z0),(.35+rng.random()*.39,.23,.14),rng.randint(1,999),3,rock[3])

def art(api,cfg,materials,raw):
    scene=api['scene']
    cam=api['cam']
    size=api['size']
    width=api['width']
    height=api['height']
    ppm=api['ppm']
    right,up,back=(api[k] for k in ('right','up','back'))
    mesh,shale,strand=api['mesh'],api['shale'],api['strand']
    raw=Path(raw)
    raw.mkdir(parents=True,exist_ok=True)
    rock=[materials[k] for k in cfg['materials']]
    primary=rock[0].copy()
    primary.name='Continuous rock stratification'
    nodes,links=primary.node_tree.nodes,primary.node_tree.links
    co=next(n for n in nodes if n.bl_idname=='ShaderNodeTexCoord')
    coord=nodes.new('ShaderNodeVectorMath')
    coord.operation='MULTIPLY'
    coord.inputs[1].default_value=tuple(cfg['grainScale'])
    links.new(co.outputs['Object'],coord.inputs[0])
    sediment=nodes.new('ShaderNodeTexNoise')
    sediment.inputs['Scale'].default_value=1
    sediment.inputs['Detail'].default_value=2.6
    links.new(coord.outputs[0],sediment.inputs[0])
    bs=nodes.get('Principled BSDF')
    col=bs.inputs['Base Color'].links[0].from_socket
    mix=nodes.new('ShaderNodeMixRGB')
    mix.blend_type='MULTIPLY'
    mix.inputs[0].default_value=.34
    links.new(col,mix.inputs[1])
    sand=nodes.new('ShaderNodeValToRGB')
    sand.color_ramp.elements[0].position=.22
    snow=cfg.get('snow')
    fall=cfg.get('waterfall')
    divide=cfg.get('division')
    veins=cfg.get('veins')
    grove=cfg.get('grove')
    split_stone=cfg.get('splitStone')
    sand.color_ramp.elements[0].color=tuple(snow['rockTone'][0]) if snow else (.37,.29,.19,1)
    sand.color_ramp.elements[1].position=.78
    sand.color_ramp.elements[1].color=tuple(snow['rockTone'][1]) if snow else (1.22,1.03,.83,1)
    links.new(sediment.outputs['Fac'],sand.inputs[0])
    links.new(sand.outputs[0],mix.inputs[2])
    links.new(mix.outputs[0],bs.inputs['Base Color'])
    if snow:
        geometry=nodes.new('ShaderNodeNewGeometry')
        xyz=nodes.new('ShaderNodeSeparateXYZ')
        links.new(geometry.outputs['Normal'],xyz.inputs[0])
        rough=nodes.new('ShaderNodeTexNoise')
        rough.inputs['Scale'].default_value=snow['flakes'][0]
        rough.inputs['Detail'].default_value=snow['flakes'][1]
        links.new(co.outputs['Object'],rough.inputs['Vector'])
        grain=nodes.new('ShaderNodeMath');grain.operation='MULTIPLY_ADD'
        grain.inputs[1].default_value=snow['flakes'][2]
        grain.inputs[2].default_value=-snow['flakes'][2]/2
        links.new(rough.outputs['Fac'],grain.inputs[0])
        tally=nodes.new('ShaderNodeMath');tally.operation='ADD'
        links.new(xyz.outputs['Z'],tally.inputs[0]);links.new(grain.outputs[0],tally.inputs[1])
        fuzzy=nodes.new('ShaderNodeMapRange')
        fuzzy.interpolation_type='SMOOTHERSTEP'
        fuzzy.inputs['From Min'].default_value=snow['flakes'][3]
        fuzzy.inputs['From Max'].default_value=snow['flakes'][4]
        links.new(tally.outputs[0],fuzzy.inputs['Value'])
        dust=nodes.new('ShaderNodeValToRGB')
        dust.color_ramp.elements[0].color=tuple(snow['white'][0])
        dust.color_ramp.elements[1].color=tuple(snow['white'][1])
        links.new(rough.outputs['Fac'],dust.inputs[0])
        deposits=nodes.new('ShaderNodeMixRGB')
        links.new(fuzzy.outputs[0],deposits.inputs[0])
        links.new(mix.outputs[0],deposits.inputs[1])
        links.new(dust.outputs[0],deposits.inputs[2])
        links.new(deposits.outputs[0],bs.inputs['Base Color'])
    if grove:
        geo=nodes.new('ShaderNodeNewGeometry')
        axis=nodes.new('ShaderNodeSeparateXYZ')
        links.new(geo.outputs['Normal'],axis.inputs[0])
        a,b,scale,amount=grove['moss']
        moss=nodes.new('ShaderNodeTexNoise')
        moss.inputs['Scale'].default_value=scale
        moss.inputs['Detail'].default_value=4.2
        links.new(co.outputs['Object'],moss.inputs['Vector'])
        gain=nodes.new('ShaderNodeMath');gain.operation='MULTIPLY_ADD'
        gain.inputs[1].default_value=amount
        gain.inputs[2].default_value=-amount*.38
        links.new(moss.outputs['Fac'],gain.inputs[0])
        upness=nodes.new('ShaderNodeMath');upness.operation='ADD'
        links.new(axis.outputs['Z'],upness.inputs[0]);links.new(gain.outputs[0],upness.inputs[1])
        wet=nodes.new('ShaderNodeMapRange');wet.interpolation_type='SMOOTHERSTEP'
        wet.inputs['From Min'].default_value=a;wet.inputs['From Max'].default_value=b
        links.new(upness.outputs[0],wet.inputs['Value'])
        fern=nodes.new('ShaderNodeValToRGB')
        fern.color_ramp.elements[0].color=(.042,.069,.031,1)
        fern.color_ramp.elements[1].color=(.245,.328,.093,1)
        links.new(moss.outputs['Fac'],fern.inputs[0])
        coat=nodes.new('ShaderNodeMixRGB')
        links.new(wet.outputs[0],coat.inputs[0]);links.new(mix.outputs[0],coat.inputs[1]);links.new(fern.outputs[0],coat.inputs[2])
        links.new(coat.outputs[0],bs.inputs['Base Color'])
    rock[0]=primary
    if divide:
        geo=nodes.new('ShaderNodeNewGeometry')
        separate=nodes.new('ShaderNodeSeparateXYZ')
        links.new(geo.outputs['Position'],separate.inputs['Vector'])
        fraction=nodes.new('ShaderNodeMapRange')
        fraction.interpolation_type='SMOOTHERSTEP'
        fraction.inputs['From Min'].default_value=divide['at']-divide['blend']*.5
        fraction.inputs['From Max'].default_value=divide['at']+divide['blend']*.5
        links.new(separate.outputs['X'],fraction.inputs['Value'])
        tint=nodes.new('ShaderNodeMixRGB')
        tint.blend_type='MULTIPLY'
        tint.inputs[2].default_value=(1.20,.60,.85,1)
        links.new(mix.outputs[0],tint.inputs[1])
        links.new(fraction.outputs[0],tint.inputs[0])
        links.new(tint.outputs[0],bs.inputs['Base Color'])
        rock.extend(materials[name] for name in divide['eastern'])
    near_sides={1,2}
    last=size-1
    base_floor=-cfg['embed']
    gate=cfg.get('gate')
    profiles=[]
    origin=[(.5,.5),(size-.5,.5),(size-.5,size-.5),(.5,size-.5)]
    tangents=[(1,0),(0,1),(-1,0),(0,-1)]
    offsets=[(0,-1),(1,0),(0,1),(-1,0)]
    def smooth(t):
        t=max(0,min(1,t))
        return t*t*(3-2*t)
    def global_at(side,u):
        angle=(side*last+u)*math.tau/(4*last)
        return math.cos(angle),math.sin(angle)
    def grain(side,u,z,salt):
        a,b=global_at(side,u)
        return noise_vector(Vector((a*7.3+salt,b*7.3,z)))[0]
    def p(side,u,d,z):
        ox,oy=origin[side]; tx,ty=tangents[side]; nx,ny=offsets[side]
        radius=cfg['cornerRadius']
        if u<radius or u>last-radius:
            entering=u<radius
            corner=side if entering else (side+1)%4
            prev,nxt=tangents[(corner+3)%4],tangents[corner]
            angle=(.25+.25*u/radius)*math.pi if entering else .25*(u-last+radius)*math.pi/radius
            cx,cy=origin[corner]
            cx+=radius*(nxt[0]-prev[0])
            cy+=radius*(nxt[1]-prev[1])
            ap=-(math.cos(angle));bp=math.sin(angle)
            rx,ry=nxt[0]*ap+prev[0]*bp,nxt[1]*ap+prev[1]*bp
            return (cx+rx*(radius+d),-(cy+ry*(radius+d)),z)
        return (ox+tx*u+nx*d,-(oy+ty*u+ny*d),z)
    def xy(side,u):
        ox,oy=origin[side];tx,ty=tangents[side]
        return ox+tx*u,oy+ty*u
    rings=cfg['rings']
    for side in range(4):
        near=side in near_sides
        if side not in cfg['sides']: continue
        n=round(last/cfg['sample'])
        verts=[]
        faces=[]
        floor_lines=[]
        side_heights=[]
        knob=cfg['nearHeight'] if near else cfg['farHeight']
        low=cfg['cornerHeight'][side]
        high=cfg['cornerHeight'][(side+1)%4]
        for i in range(n+1):
            u=last*i/n
            fade=smooth(u/cfg['cornerReach'])*smooth((last-u)/cfg['cornerReach'])
            a,b=global_at(side,u)
            g=grain(side,u,1.32,3.1)
            a1=noise_vector(Vector((a*10.5,b*10.5,2.59)))[0]
            a2=noise_vector(Vector((a*29.6,b*29.6,9.1)))[1]
            a3=noise_vector(Vector((a*71.3,b*71.3,2.61)))[2]
            irregular= .61*g+.35*a1+.16*a2+.054*a3
            share=smooth((xy(side,u)[0]-divide['at'])/divide['blend']+.5) if divide else 0
            if divide:
                irregular+=share*.64*(abs(a1*.78+a2*.58)+a2*.42)-.090
                irregular+=(1-share)*.10*math.sin(u*1.07+side)
            roughness=cfg['nearVariation'] if near else cfg['heightVariation']
            crown=(low+(high-low)*smooth(u/last))*(1-fade)+knob*(1+max(-.28,min(.28,irregular*roughness)))*fade
            if near: crown=max(cfg['nearClamp'][0],min(cfg['nearClamp'][1],crown))
            if gate and side==gate['side']:
                crown=max(crown,gate['backCrown']*smooth(1-abs(u+.5-gate['at'])/gate['backReach']))
            if fall and side==fall['side']:
                crown=max(crown,knob+(fall['backCrown']-knob)*smooth(1-abs(u+.5-fall['at'])/fall['backReach']))
            if grove and side==grove['side']:
                crown+=grove['rise']*smooth(1-abs(u+.5-grove['at'])/grove['crownReach'])
            if split_stone and side==split_stone['side']:
                gain,reach=split_stone['raise']
                crown+=gain*smooth(1-abs(u+.5-split_stone['at'])/reach)
            c0,c1=cfg['cornerDepth'][side],cfg['cornerDepth'][(side+1)%4]
            shell=(c0+(c1-c0)*smooth(u/last))*(1-fade)+(cfg['nearDepth'] if near else 1)*fade
            shelf=.14*math.sin(u*.61+side)+.19*math.sin(u*1.73+side)+.08*math.sin(u*3.79)
            toe=-cfg['toeDepth']+.25*grain(side,u,0,4)
            for j,(level,depth) in enumerate(rings):
                weld=crown if near else knob+(crown-knob)*level**1.05
                vertical=(crown*(1-fade)+weld*fade)*level
                z=base_floor if j in (0,len(rings)-1) else vertical
                if j not in (0,len(rings)-1):
                    z+=fade*(.055+.08*level)*grain(side,u,level*4.6,10+j*.1)
                d=toe*(1-min(1,j/len(rings)))+depth*shell
                d+=fade*(.18 if near else .49)*grain(side,u,level*2.1,9.12)
                d+=fade*shelf*(1-.67*level)*min(1,j/2)
                d+=fade*.18*noise_vector(Vector((a*39.2+level*2.5,b*39.2+level*.8,level*5+j*.09)))[1]
                if not near:
                    d+=fade*cfg['gullyDepth']*(max(0,math.cos(u*1.19+1.2*math.sin(u*.49)+.47*level))**9)*(.30+.7*level)
                if gate and side==gate['side'] and j < gate['frontRings']:
                    du=u+.5-gate['at']
                    top=gate['spring']+gate['arch']*math.sqrt(max(0,1-(du/gate['half'])**2))
                    mask=smooth((gate['half']+.12-abs(du))/.37)*smooth((top+.19-z)/.44)
                    d+=gate['recess']*mask
                if fall and side==fall['side'] and j<fall['face']:
                    du=abs(u+.5-fall['at'])
                    d+=fall['channel']*smooth(1-du/fall['half'])*math.sin(math.pi*level)
                if split_stone and side==split_stone['side'] and j<=18:
                    reach,deep=split_stone['channel']
                    centre=u+.5-split_stone['at']+.14*math.sin(z*2.5)
                    d+=deep*smooth(1-abs(centre)/reach)*smooth(1-z/(knob*.94))
                if divide and j not in (0,len(rings)-1):
                    fault=abs(math.sin(u*1.6+level*7.0+side*.8))
                    older=abs(math.sin(u*.82+level*5.3+side*.52))
                    rift=share*divide['eastRift']*(1-fault)**4+(1-share)*divide['westRift']*(1-older)**5
                    z+=fade*share*divide['roofTilt']*(.24 if near else .75)*math.sin(u*1.87+level*5.3)*level
                    d+=fade*rift*min(j/3,1)*(.5+.5*level)
                verts.append(p(side,u,d,z))
            if i:
                step=len(rings)
                for j in range(step):
                    k=(j+1)%step
                    q=(i-1)*step+j;r=(i-1)*step+k
                    faces.append((q,q+step,r+step,r))
            side_heights.append(crown)
            floor_lines.append(toe)
        step=len(rings)
        faces.extend([tuple(range(step-1,-1,-1)),tuple(range(n*step,(n+1)*step))])
        ob=mesh('Joined continuous rock escarpment',verts,faces,rock[0],True)
        for m in rock[1:]: ob.data.materials.append(m)
        for f in ob.data.polygons:
            k=f.index//step;i=f.index%step
            u=last*k/n
            wave=grain(side,u,1.3,5.7)
            if split_stone and side==split_stone['side'] and i<17 and abs(u+.5-split_stone['at'])<.50+.17*math.sin(i*.54):
                f.material_index=2
            elif divide:
                e=smooth((xy(side,u)[0]-divide['at'])/divide['blend']+.5)
                if e>.45 and i in cfg['strata'] and abs(math.sin(u*.75+i*.51))>.82 and wave>-.43:
                    f.material_index=4
                elif e>.65 and wave>.32 and i%4==2:
                    f.material_index=5
                elif e<.62 and i in cfg['strata'] and wave>.42:
                    f.material_index=1
            elif not snow and i in cfg['strata'] and wave+grain(side,u,i*.43,6.9)>.37:
                f.material_index=3
            elif not snow and i%4==2 and wave>.48:
                f.material_index=1
        rng=random.Random(cfg['seed']+side*571)
        for i in range(round(last/cfg['screeSpacing'])):
            u=(i+.4)*cfg['screeSpacing']+rng.uniform(-.22,.22)
            if u<.28 or u>last-.28 or (gate and side==gate['side'] and abs(u+.5-gate['at'])<gate['half']-.26): continue
            for q in range(rng.randint(2,5)):
                t=u+rng.uniform(-.36,.36)
                d=-cfg['toeDepth']-rng.uniform(.05,.78)
                rx=rng.uniform(.09,.46)
                shale('Embedded scree',p(side,t,d,.015),(rx,rx*rng.uniform(.49,.88),rng.uniform(.035,.12)),i*29+q,2,rock[(q+i)%len(rock)])
        if grove and side==grove['side']:
            rooted_grove(api,cfg,materials,verts,n,step,last,p)
        if split_stone and side==split_stone['side']:
            fitted_split_stone(api,cfg,materials,rock,p)
        if veins:
            nx,ny=offsets[side]
            vein_inlays(api,veins,materials,side,verts,n,step,last,(nx,-ny,0))
        if divide:
            nx,ny=offsets[side]
            tx,ty=tangents[side]
            divided_detail(api,cfg,materials,side,verts,n,step,last,Vector((nx,-ny,0)),Vector((tx,-ty,0)),p)
        if fall and side==fall['side']:
            fall_mesh(cfg,api,materials,ob,verts,n,step,last,p)
        if gate and side==gate['side']:
            middle=gate['at']-.5
            half=gate['half']
            rise=gate['arch']
            spring=gate['spring']
            inset=gate['recess']-cfg['toeDepth']-.48
            edge= inset-.37
            def bush(name,pts,d0,d1,mat):
                vs=[p(side,middle+x,d,z) for d in (d0,d1) for x,z in pts]
                m=len(pts)
                fs=[tuple(range(m)),tuple(range(2*m-1,m-1,-1))]
                fs.extend((i,(i+1)%m,(i+1)%m+m,i+m) for i in range(m))
                return mesh(name,vs,fs,mat,False)
            angles=[math.pi*j/gate['archBlocks'] for j in range(gate['archBlocks']+1)]
            door_outline=[(-half+.18,base_floor),(half-.18,base_floor),(half-.18,spring)]
            door_outline.extend(((half-.18)*math.cos(a),spring+(rise-.15)*math.sin(a)) for a in angles[1:])
            mineral=gate.get('mineral')
            if not mineral: bush('Sealed face',door_outline,inset-.01,inset+.29,materials['shadow'])
            for sign in (-1,1):
                foot=0
                for h in gate['jambCourses']:
                    pts=[(sign*(half-.19),foot-.075),(sign*(half+.58),foot-.12),(sign*(half+.56),foot+h),(sign*(half-.20),foot+h-.02)]
                    bush('Bonded jamb',pts,edge,inset+.35,rock[(int(foot*10)+sign)%len(rock)])
                    foot+=h
            for j,(a,b) in enumerate(zip(angles,angles[1:])):
                inside=[((half-.20)*math.cos(t),spring+(rise-.19)*math.sin(t)) for t in (a,b)]
                outside=[((half+.59)*math.cos(t),spring+(rise+.57)*math.sin(t)) for t in (b,a)]
                bush('Wedge lintel',inside+outside,edge-(.16 if j==len(angles)//2 else 0),inset+.35,rock[j%len(rock)])
            if mineral:
                w,d,h,mount=mineral
                o=p(side,middle,inset-mount,base_floor+.11)
                tx,ty=tangents[side]
                yaw=math.degrees(math.atan2(-ty,tx))
                api['kit_shape'](['mineral_seal',*o,w,d,h,yaw,'stone'],materials,cfg['seed'])
                sill=[(-half-.28,-.21),(half+.25,-.24),(half+.35,.16),(-half-.32,.11)]
                bush('Bedrock dressed underneath the lock',sill,edge-.42,inset+.26,rock[1])
            else:
                for h in (.49,1.39,2.29,3.17):
                    for j in range(3):
                        u=-half+.79+j*1.43+(.18 if h>2.0 else -.03)
                        b=[(u-.63,h-.42),(u+.66,h-.43),(u+.65,h+.40),(u-.63,h+.42)]
                        bush('Rough tooled door leaf',b,inset-.075,inset-.015,rock[1 if j%2 else 0])
                for j,dx in enumerate((-.97,.34,1.12)):
                    head=2.24+j*.51
                    strand('Seal cord',[p(side,middle+x,inset-.12,z) for x,z in ((-1.74,head+.18),(dx-.60,head),(dx,head-.08),(1.69,head+.12))],.035,materials['rope'])
                    sign=(-1)**j
                    paper=[(dx-.15,head+.05),(dx+.15,head),(dx+.19*sign+.13,head-.82),(dx+.19*sign-.12,head-.89)]
                    bush('Ceremonial paper',paper,inset-.17,inset-.161,materials['paper'])
                    for k in range(3):
                        z=head-.18-k*.17
                        x=dx+sign*.036*k
                        strand('Abstract seal ink',[p(side,middle+x+off,inset-.18,z+.04*math.sin(f*3.1)) for f,off in enumerate((-.08,.039,.082,.011))],.017,materials['seal_red'])
            for j in range(3):
                z=base_floor+.09*j
                d=edge-.34+.20*j
                bush('Rock-cut worn threshold',[(-half+.14,z),(half-.16,z-.033),(half-.21,z+.12),(-half+.21,z+.11)],d,d+.36,rock[j%len(rock)])
        curves=[o for o in scene.objects if o.type=='CURVE']
        if curves:
            bpy.ops.object.select_all(action='DESELECT')
            for o in curves: o.select_set(True)
            bpy.context.view_layer.objects.active=curves[0]
            bpy.ops.object.convert(target='MESH')
        bpy.ops.object.select_all(action='DESELECT')
        for o in [o for o in scene.objects if o.type=='MESH']: o.select_set(True)
        bpy.context.view_layer.objects.active=ob
        bpy.ops.object.join()
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        verts=[ob.matrix_world@v.co for v in ob.data.vertices]
        left=math.floor(min(v.dot(right) for v in verts)*ppm)-3
        right_px=math.ceil(max(v.dot(right) for v in verts)*ppm)+3
        bottom=math.floor(min(v.dot(up) for v in verts)*ppm)-3
        top=math.ceil(max(v.dot(up) for v in verts)*ppm)+3
        wide,tall=right_px-left,top-bottom
        cam.data.ortho_scale=wide/ppm
        cam.location=right*((left+right_px)*.5/ppm)+up*((bottom+top)*.5/ppm)+back*120
        scene.render.resolution_x,scene.render.resolution_y=wide,tall
        scene.render.image_settings.file_format='PNG'
        scene.render.image_settings.color_mode='RGBA'
        scene.render.film_transparent=True
        scene.cycles.samples=cfg['samples']
        scene.render.filepath=str(raw/f'side{side}.png')
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(ob,do_unlink=True)
        for lamp in [o for o in scene.objects if o.get('arena_sprite_light')]: bpy.data.objects.remove(lamp,do_unlink=True)
        stops=[min(last,j*cfg['span']) for j in range(math.ceil(last/cfg['span'])+1)]
        anchors=[]
        for u0,u1 in zip(stops,stops[1:]):
            round_to=round((u0+u1)/2-.5)+.5
            x,y=xy(side,round_to)
            b0,b1=[round((v[0]-v[1])*width/2) for v in (xy(side,u0),xy(side,u1))]
            anchors.append((min(b0,b1),max(b0,b1),x,y))
        feet=[p(side,last*f,-cfg.get('heightFootInset',.5),0) for f in cfg['heightSamples']]
        profiles.append(dict(side=side,left=left,top=top,near=near,anchors=anchors,z=[round(side_heights[round(n*f)],4) for f in cfg['heightSamples']],foot=[(round(Vector(v).dot(right)*ppm),round(-Vector(v).dot(up)*ppm)) for v in feet]))
    (raw/'walls.json').write_text(json.dumps(dict(kit=api['kit'],width=width,height=height,span=cfg['span'],profiles=profiles,cut=cfg['cut'],heightSamples=cfg['heightSamples'],seamSearch=cfg.get('seamSearch'))),encoding='utf-8')

