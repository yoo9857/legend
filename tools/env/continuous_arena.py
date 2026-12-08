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
    rock[0]=primary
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
            roughness=cfg['nearVariation'] if near else cfg['heightVariation']
            crown=(low+(high-low)*smooth(u/last))*(1-fade)+knob*(1+max(-.28,min(.28,irregular*roughness)))*fade
            if near: crown=max(cfg['nearClamp'][0],min(cfg['nearClamp'][1],crown))
            if gate and side==gate['side']:
                crown=max(crown,gate['backCrown']*smooth(1-abs(u+.5-gate['at'])/gate['backReach']))
            if fall and side==fall['side']:
                crown=max(crown,knob+(fall['backCrown']-knob)*smooth(1-abs(u+.5-fall['at'])/fall['backReach']))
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
        ob=mesh('Jointed continuous sandstone escarpment',verts,faces,rock[0],True)
        for m in rock[1:]: ob.data.materials.append(m)
        for f in ob.data.polygons:
            k=f.index//step;i=f.index%step
            u=last*k/n
            wave=grain(side,u,1.3,5.7)
            if not snow and i in cfg['strata'] and wave+grain(side,u,i*.43,6.9)>.37:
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
            bush('Sealed face',door_outline,inset-.01,inset+.29,materials['shadow'])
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

