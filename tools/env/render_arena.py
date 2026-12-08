import bpy
import csv
import json
import math
import random
import sys
import time
from mathutils import Vector
from mathutils.noise import fractal
from pathlib import Path

started = time.perf_counter()
root = Path(__file__).resolve().parents[2]
out = root / 'public' / 'assets' / 'env'
out.mkdir(parents=True, exist_ok=True)
spec = json.loads(Path(sys.argv[-1]).read_text())
kit = spec['art']['kit']
size, width, height = (spec[k] for k in ('size','width','height'))
ppm = width / math.sqrt(2)
chunk = 512
cliff_span = 8
cliff_variants = 8
ox, oy = size * width // 2, 0
rng = random.Random(708143)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 3
scene.view_settings.view_transform = 'AgX'
scene.render.resolution_percentage = 100
scene.world = bpy.data.worlds.new('Cave ambient')
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value = (.22,.27,.34,1)
bg.inputs[1].default_value = .38
bpy.ops.object.camera_add(rotation=(math.radians(60),0,math.radians(45)))
cam = bpy.context.object
cam.data.type = 'ORTHO'
cam.data.sensor_fit = 'HORIZONTAL'
cam.data.clip_end = 300
scene.camera = cam
rot = cam.rotation_euler.to_matrix()
right, up, back = (rot @ Vector(v) for v in ((1,0,0),(0,1,0),(0,0,1)))

def sun(name, direction, color, strength):
    light = bpy.data.lights.new(name,'SUN')
    light.energy, light.color, light.angle = strength,color,.16
    obj = bpy.data.objects.new(name,light)
    scene.collection.objects.link(obj)
    obj.rotation_euler = Vector(direction).to_track_quat('-Z','Y').to_euler()

sun('Warm upper-left key',(.95,.12,-.85),(1,.88,.71),3.3)
sun('Cool rim',(-.8,.9,-.30),(.39,.65,1),1.85)

def surface(name, shades, rough, scale, strength, cracks=False, bands=False):
    material=bpy.data.materials.new(name)
    material.use_nodes=True
    nodes, links=material.node_tree.nodes,material.node_tree.links
    bs=nodes.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=rough
    coords=nodes.new('ShaderNodeTexCoord')
    noise=nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value=scale
    noise.inputs['Detail'].default_value=5
    links.new(coords.outputs['Object'],noise.inputs['Vector'])
    ramp=nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements.remove(ramp.color_ramp.elements[1])
    for i,(at,color) in enumerate(shades):
        stop=ramp.color_ramp.elements.new(at) if i else ramp.color_ramp.elements[0]
        stop.position,stop.color=at,(*color,1)
    major=nodes.new('ShaderNodeTexNoise')
    major.inputs['Scale'].default_value=.38 if cracks else 1.7
    major.inputs['Detail'].default_value=2
    links.new(coords.outputs['Object'],major.inputs['Vector'])
    detail=nodes.new('ShaderNodeMixRGB')
    detail.inputs[0].default_value= .77 if bands else .43 if cracks else .30
    links.new(noise.outputs['Fac'],detail.inputs[1])
    links.new(major.outputs['Fac'],detail.inputs[2])
    links.new(detail.outputs[0],ramp.inputs[0])
    if bands:
        layer_coords=nodes.new('ShaderNodeVectorMath')
        layer_coords.operation='MULTIPLY'
        layer_coords.inputs[1].default_value=(.18,.27,3.7)
        links.new(coords.outputs['Object'],layer_coords.inputs[0])
        links.new(layer_coords.outputs[0],major.inputs['Vector'])
        major.inputs['Roughness'].default_value=.7
    links.new(ramp.outputs[0],bs.inputs['Base Color'])
    bump=nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value=strength
    bump.inputs['Distance'].default_value=.11
    links.new(noise.outputs['Fac'],bump.inputs['Height'])
    links.new(bump.outputs[0],bs.inputs['Normal'])
    if cracks:
        vor=nodes.new('ShaderNodeTexVoronoi')
        vor.feature='DISTANCE_TO_EDGE'
        vor.inputs['Scale'].default_value=1.4
        warp=nodes.new('ShaderNodeVectorMath')
        warp.operation='SCALE'
        warp.inputs['Scale'].default_value=.34
        links.new(noise.outputs['Color'],warp.inputs[0])
        add=nodes.new('ShaderNodeVectorMath')
        add.operation='ADD'
        links.new(coords.outputs['Object'],add.inputs[0])
        links.new(warp.outputs[0],add.inputs[1])
        links.new(add.outputs[0],vor.inputs['Vector'])
        seam=nodes.new('ShaderNodeMapRange')
        seam.inputs['From Min'].default_value=.006
        seam.inputs['From Max'].default_value=.045
        seam.inputs['To Min'].default_value=.23
        links.new(vor.outputs[0],seam.inputs[0])
        mix=nodes.new('ShaderNodeVectorMath')
        mix.operation='SCALE'
        links.new(ramp.outputs[0],mix.inputs[0])
        links.new(seam.outputs[0],mix.inputs['Scale'])
        links.new(mix.outputs[0],bs.inputs['Base Color'])
        groove=nodes.new('ShaderNodeBump')
        groove.inputs['Strength'].default_value=.53
        groove.inputs['Distance'].default_value=.045
        links.new(bump.outputs[0],groove.inputs['Normal'])
        links.new(seam.outputs[0],groove.inputs['Height'])
        links.new(groove.outputs[0],bs.inputs['Normal'])
    if bands:
        streak=nodes.new('ShaderNodeTexNoise')
        stretch=nodes.new('ShaderNodeVectorMath')
        stretch.operation='MULTIPLY'
        stretch.inputs[1].default_value=(3.3,3.3,.23)
        links.new(coords.outputs['Object'],stretch.inputs[0])
        links.new(stretch.outputs[0],streak.inputs['Vector'])
        gloss=nodes.new('ShaderNodeMapRange')
        gloss.inputs['From Min'].default_value=.39
        gloss.inputs['From Max'].default_value=.59
        gloss.inputs['To Min'].default_value=.86
        gloss.inputs['To Max'].default_value=.18
        links.new(streak.outputs[0],gloss.inputs[0])
        links.new(gloss.outputs[0],bs.inputs['Roughness'])
        ao=nodes.new('ShaderNodeAmbientOcclusion')
        ao.inputs['Distance'].default_value=.58
        links.new(ramp.outputs[0],ao.inputs['Color'])
        links.new(ao.outputs['Color'],bs.inputs['Base Color'])
    return material

rock=surface('Charcoal and oxidized shale',[(.11,(.012,.016,.020)),(.44,(.053,.065,.071)),(.62,(.16,.145,.128)),(.83,(.36,.33,.28))],.87,6.8,.48,bands=True)
stone=surface('Dressed granite',[(.2,(.043,.044,.05)),(.78,(.19,.17,.14))],.84,9,.4,True)
bone=surface('Calcified ivory',[(.18,(.10,.081,.055)),(.78,(.42,.33,.21))],.78,10,.26)
iron=surface('Blackened iron',[(.15,(.022,.014,.011)),(.76,(.14,.071,.038))],.53,11,.32)
wet=surface('Cold mineral seep',[(.16,(.012,.026,.035)),(.82,(.030,.049,.064))],.31,12,.20)
def mesh(name,verts,faces,material,smooth=False):
    me=bpy.data.meshes.new(name)
    me.from_pydata(verts,[],faces)
    me.update()
    obj=bpy.data.objects.new(name,me)
    scene.collection.objects.link(obj)
    obj.data.materials.append(material)
    if smooth:
        for p in me.polygons:
            p.use_smooth=True
    return obj

def shale(name,center,scale,seed,detail=3,mat=None):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail,radius=1)
    obj=bpy.context.object
    obj.name=name
    for v in obj.data.vertices:
        p=v.co.copy()
        ridge=fractal(p*2+Vector((seed,0,0)),.82,2.1,4)
        factor=1+.19*ridge+.09*math.sin(p.z*14+2*p.x)
        v.co=Vector(tuple(center[i]+p[i]*scale[i]*factor for i in range(3)))
    obj.data.materials.append(mat or rock)
    for poly in obj.data.polygons:
        poly.use_smooth=True

def escarpment(k, along_x, terrain=None, mineral=None):
    h=(4.5,5.15,3.85,4.85,4.24,5.04,3.91,4.76)[k]
    nx,nz=97,54
    verts=[]
    for side in (0,1):
        for j in range(nz):
            t=j/(nz-1)
            for i in range(nx):
                s=i/(nx-1)
                u=(cliff_span+.17)*(s-.5)
                noise=fractal(Vector((u*2.1,k*12+side,t*6.1)),.81,2.2,4)
                crest=4.35+math.sin(math.pi*s)**.7*(h-4.35+(.43+.04*k)*math.sin(s*(5.4+k)+k)+.33*math.sin(s*(19+2*k)+k))
                peak=math.exp(-((s-(.23+.08*(k%6)))/(.09+.02*(k%3)))**2)
                crest+=.30+(.69 if k%3==0 else -.27)*peak
                if terrain=='strata':
                    crest=4.03-.21*math.cos(u*.72+k)+.39*math.sin((u+2.7)*.63+k*.57)+.12*math.sin(u*2.9+k*3)
                z=-.16+t*(crest*.83)+.10*noise*t
                seam=math.sin(t*math.tau*(3.3+.22*k)+2.6*s+.18*math.sin(u*2)+k*.5)
                layer=.27*max(0,seam)**4-.16*max(0,-seam)**2
                split=.22*math.sin(u*3.9+t*1.8+k)+.10*math.sin(u*8.7-t*2.1)
                if terrain=='strata':
                    ledge=.69+.12*math.cos(u*.47+k)
                    layer=.39*math.exp(-((t-ledge)/.058)**2)+.24*math.exp(-((t-.32+.052*math.sin(u*.54))/ .06)**2)-.18*math.exp(-((t-ledge+.08)/.048)**2)
                    split*=.63
                gouge=0
                if not side and k in (1,4,6):
                    for mark in range(4):
                        slash=(t-.51)*1.74-.62+mark*.16
                        gouge+=math.exp(-((u-slash)/.047)**2)*math.exp(-((t-.585)/.13)**6)
                v=(-.50 if side else .40)+(noise*.23+split+layer+.48*math.sin(t*math.pi)**3)*(1 if not side else -.57)+.14*gouge
                verts.append((u,-v,z) if along_x else (v,-u,z))
    k0=nx*nz
    faces=[]
    for side in (0,1):
        for j in range(nz-1):
            for i in range(nx-1):
                a=side*k0+j*nx+i
                f=(a,a+1,a+1+nx,a+nx)
                faces.append(f if side else f[::-1])
    rim=list(range(nx))+[j*nx+nx-1 for j in range(1,nz)]+list(range(k0-2,k0-nx-1,-1))+[j*nx for j in range(nz-2,0,-1)]
    faces.extend((a,a+k0,b+k0,b) for a,b in zip(rim,rim[1:]+rim[:1]))
    obj=mesh('Single stratified cliff mass',verts,faces,rock,True)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    if mineral is not None:
        normal=Vector((0,-.014,0) if along_x else (.014,0,0))
        def point(i,j):
            return tuple(Vector(verts[nx*nz+j*nx+i])+normal)
        for seam in range(2+k%2):
            start=3+seam*32+(k*3)%7
            indices=[(i,min(nz-5,max(4,round(nz*(.26+seam*.16)+4.4*math.sin(i*.155+k*2)+2.8*math.sin(i*.47+k+seam))))) for i in range(start,min(nx-3,start+25+(k+seam)%10))]
            if len(indices)<4: continue
            split=len(indices)//2
            first=[point(i,j) for i,j in indices[:split+1]]
            second=[point(i,j) for i,j in indices[split+2:]]
            strand('Raw mineral fault',first,.014+seam*.004,mineral)
            if len(second)>1: strand('Buried continuation',second,.012,mineral)
            ii,jj=indices[split]
            spur=[point(ii+t,min(nz-3,jj+round(t*.72))) for t in range(0,min(10,nx-ii))]
            if len(spur)>1: strand('Thin branch of ore',spur,.009,mineral)
    for i in range(5+k):
        u=rng.uniform(-cliff_span*.46,cliff_span*.46)
        dims=(rng.uniform(.29,.69),rng.uniform(.33,.68),rng.uniform(.29,.83))
        shale('Fractured cliff toe',(u,-.24,-.21) if along_x else (.24,-u,-.21),dims,k*7+i,2)

def column(material,z,rings,name,center=(0,0),sides=11):
    verts=[]
    for j,(rise,rx,ry,x,y) in enumerate(rings):
        for i in range(sides):
            a=math.tau*i/sides
            f=1+.09*math.sin(i*7+j*2)
            verts.append((center[0]+x+math.cos(a)*rx*f,center[1]+y+math.sin(a)*ry*f,z+rise))
    faces=[tuple(range(sides-1,-1,-1))]
    for j in range(len(rings)-1):
        for i in range(sides):
            a=j*sides+i
            b=j*sides+(i+1)%sides
            faces.append((a,b,b+sides,a+sides))
    a=(len(rings)-1)*sides
    return mesh(name,verts,faces+[tuple(range(a,a+sides))],material,True)

def cube(name,pos,scale,mat,angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=pos,rotation=(0,0,angle))
    obj=bpy.context.object
    obj.name=name
    obj.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    obj.data.materials.append(mat)
    mod=obj.modifiers.new('Worn edges','BEVEL')
    mod.width=.04
    mod.segments=3
    obj.modifiers.new('Face normals','WEIGHTED_NORMAL')

meta={}
def render(name,r0,u0,w,h,density,format):
    cam.data.ortho_scale=w/density
    cam.location=right*(r0+w/density/2)+up*(u0+h/density/2)+back*120
    scene.render.resolution_x,scene.render.resolution_y=w,h
    scene.render.image_settings.file_format=format
    scene.render.image_settings.color_mode='RGBA' if format=='PNG' else 'RGB'
    scene.render.image_settings.quality=92
    scene.render.film_transparent=format=='PNG'
    scene.render.filepath=str(out/(kit+'_'+name+('.png' if format=='PNG' else '.jpg')))
    bpy.ops.render.render(write_still=True)

def sprite(name,layer=1):
    bpy.context.view_layer.update()
    points=[o.matrix_world @ v.co for o in scene.objects if o.type=='MESH' for v in o.data.vertices]
    r=[v.dot(right) for v in points]
    u=[v.dot(up) for v in points]
    pad=.19
    r0,u0=min(r)-pad,min(u)-pad
    w,h=math.ceil((max(r)+pad-r0)*2*ppm),math.ceil((max(u)+pad-u0)*2*ppm)
    render(name,r0,u0,w,h,2*ppm,'PNG')
    meta[name]=[w/2,h/2,round(-r0*ppm,3),round(h/2+u0*ppm,3),layer]
    for obj in list(scene.objects):
        if obj.type=='MESH' or obj.get('arena_sprite_light'):
            bpy.data.objects.remove(obj,do_unlink=True)

def strand(name,points,radius,material):
    curve=bpy.data.curves.new(name,'CURVE')
    curve.dimensions='3D'
    curve.resolution_u=3
    curve.bevel_depth=radius
    curve.bevel_resolution=2
    spline=curve.splines.new('POLY')
    spline.points.add(len(points)-1)
    for v,p in zip(spline.points,points):
        v.co=(*p,1)
    obj=bpy.data.objects.new(name,curve)
    scene.collection.objects.link(obj)
    curve.materials.append(material)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')

def mound(x,y,h,seed):
    shale('Split crown',(x,y,.32*h),(.38,.35,.53*h),seed,2)

def tiger_walls():
    for k in range(cliff_variants):
        for axis in ('x','y'):
            escarpment(k,axis=='x')
            sprite(f'wall_{axis}{k}')
            for j in range(10):
                u=-3.81+j*.85
                v=.15*math.sin(j*1.5+k)
                shale('Connected broken shelf',(u,v,-.095) if axis=='x' else (v,-u,-.095),(.64,.46,.29) if axis=='x' else (.46,.64,.29),k*97+j,2)
            for j in range(15):
                u=rng.uniform(-3.9,3.9)
                v=rng.uniform(-.27,.25)
                h=rng.uniform(.12,.42)
                shale('Cutaway talus',(u,v,.04) if axis=='x' else (v,-u,.04),(rng.uniform(.26,.58),rng.uniform(.30,.53),h),k*23+j,2)
            sprite(f'wall_low_{axis}{k}')
    for corner,h in [('inner',4.4),('outer',.64)]:
        for j in range(5):
            mound(rng.uniform(-.34,.34),rng.uniform(-.34,.34),h*(1-j*.12),j)
        sprite('wall_corner_'+corner)
    for k in range(4):
        for i in range(2+k):
            a=i*2.4
            x,y=.37*math.cos(a),.38*math.sin(a)
            h=(1.32,2.13,1.63,2.77)[k]*(1-i*.15)
            for j in range(1,6):
                t=j/7
                rad=.27*(1-t*.77)
                column(wet,.04+h*t,[(0,rad,rad*.86,t*.11,-t*.06),(.032,rad*.93,rad*.8,t*.11,-t*.06)],'Calcite drip collar',(x,y))
            column(wet if i==0 else rock,-.09,[(0,.27,.24,0,0),(.28,.29,.22,0,0),(.54*h,.20,.17,.036,0),(.83*h,.12,.10,.067,-.04),(h,.034,.028,.13,-.08)],'Ribbed flowstone spur',(x,y))
        shale('Cracked foundation',(0,0,.01),(.54,.49,.28),k)
        sprite(f'spur{k}')
    for k in range(2):
        for i in range(11):
            r=rng.uniform(.10,.27)
            shale('Scree fragment',(rng.uniform(-.59,.59),rng.uniform(-.42,.42),r*.15),(r,r*.72,r*.58),11+i,2)
        sprite(f'rubble{k}',0)
def longbone(x,y,a,length):
    dx,dy=math.cos(a),math.sin(a)
    strand('Long bone',[(x-dx*length/2,y-dy*length/2,.06),(x,y,.10),(x+dx*length/2,y+dy*length/2,.09)],.051,bone)
    for sign in (-1,1):
        shale('Joint',(x+sign*dx*length/2,y+sign*dy*length/2,.08),(.10,.09,.07),sign+5,2,bone)

def skull():
    shale('Brain case',(-.12,.10,.20),(.35,.30,.18),2,3,bone)
    for side in (-1,1):
        x=side*.23
        shale('Zygomatic arch',(x,-.12,.16),(.12,.23,.11),4,2,bone)
        shale('Eye socket',(x,-.126,.255),(.088,.10,.063),3,2,iron)
        column(bone,.01,[(0,.022,.025,0,-.03),(.18,.064,.059,0,0)],'Canine',(side*.145,-.40))
    shale('Short muzzle',(0,-.31,.19),(.20,.18,.10),4,2,bone)
def bowl(x,y,z,r,material):
    column(material,z,[(0,r*.37,r*.37,0,0),(.32*r,r*.78,r*.78,0,0),(.54*r,r,r,0,0),(.59*r,r*1.03,r*1.03,0,0),(.52*r,r*.88,r*.88,0,0),(.19*r,r*.52,r*.52,0,0)],'Cast bowl',(x,y),32)
def old_cave_kit():
    tiger_walls()
    for j in range(5):
        longbone(rng.uniform(-.44,.44),rng.uniform(-.35,.35),rng.uniform(0,3),rng.uniform(.57,1.03))
    sprite('bones',0)
    skull()
    sprite('skull',0)
    for j in range(7):
        y=(j-3)*.135
        r=.35-.022*abs(2-j)
        for side in (-1,1):
            strand('Rib',[(side*(.04+r*math.sin(t*math.pi*.8)),y+t*.065,.31*(1-t)**.55+.035) for t in [i/12 for i in range(13)]],.035,bone)
        shale('Vertebra',(0,y,.32),(.09,.095,.057),j,2,bone)
    sprite('ribs',0)
    for i in range(3):
        cube('Collapsed stone plinth',(0,i*.235,i*.105+.065),(.96-i*.11,.31,.18),stone,.08-i*.035)
    cube('Broken votive marker',(-.29,.30,.66),(.34,.32,1.15),stone,-.09)
    cube('Broken roof slab',(-.23,.28,1.18),(.48,.48,.18),stone,.04)
    for i in range(3):
        cube('Scored stone course',(-.29,.30,.48+i*.22),(.37,.344,.033),stone,-.09)
    sprite('ruin')
    for j in range(5):
        shale('Prayer cairn',(-.04*j,.025*j,.11+j*.21),(.52-.064*j,.43-.055*j,.145),j+6,3,stone)
    sprite('cairn')
    cube('Granite altar foot',(0,0,.14),(.88,.78,.28),stone)
    cube('Shrine pedestal',(0,0,.48),(.69,.59,.61),stone)
    cube('Mountain shrine table',(0,0,.83),(1.12,.86,.19),stone,.025)
    shale('Standing mountain tablet',(-.15,.20,1.17),(.27,.14,.54),5,3,stone)
    for x,y in [(-.35,-.19),(.13,-.23),(.34,.07)]:
        bowl(x,y,.95,.14,iron)
    altar_before=set(scene.objects)
    skull()
    for ob in set(scene.objects)-altar_before:
        ob.location.z+=.92
        ob.location.x+=.17
        ob.location.y+=.21
    sprite('altar')
    straw=surface('Twisted rice straw',[(.22,(.18,.085,.023)),(.72,(.53,.33,.115))],.82,12,.34)
    paper=surface('Mulberry paper',[(.2,(.50,.46,.37)),(.75,(.85,.81,.69))],.91,15,.05)
    for x in [-.52,.52]:
        mound(x,0,1.32,4+int(x*8))
    for j in range(2):
        strand('Braided ward cord',[(1.16*(t-.5),-.11+.016*math.sin(t*42+j*math.pi),1.17-.72*t*(1-t)+.016*math.cos(t*42+j*math.pi)) for t in [i/50 for i in range(51)]],.029,straw)
    for t in [.17,.39,.60,.81]:
        x=1.16*(t-.5)
        z=1.17-.72*t*(1-t)
        mesh('Folded paper strip',[(x-.063,-.13,z),(x+.067,-.13,z),(x+.10,-.16,z-.18),(x+.03,-.23,z-.42),(x-.076,-.22,z-.37),(x-.025,-.16,z-.17)],[(0,1,2,5),(5,2,3,4)],paper)
    sprite('rope')
    column(stone,0,[(0,.40,.40,0,0),(.20,.44,.44,0,0),(.29,.32,.32,0,0),(.82,.24,.24,0,0),(.95,.36,.36,0,0)],'Octagonal stone lantern foot',sides=8)
    bowl(0,0,.90,.51,iron)
    for j in range(6):
        a=j*math.pi/3
        column(iron,.95,[(0,.04,.04,0,0),(.25,.039,.039,.2*math.cos(a),.2*math.sin(a))],'Iron lip brace',(.28*math.cos(a),.28*math.sin(a)))
    sprite('brazier')

def kit_palette(palette, edge):
    materials={}
    for name,(r,g,b) in palette.items():
        color=[(v/255)**2.12 for v in (r,g,b)]
        tone=lambda f:tuple(min(1,v*f) for v in color)
        shades=[(.16,tone(.34)),(.46,tone(.76)),(.67,tone(1.22)),(.90,tone(1.67))]
        m=surface(name,shades,.82 if name!='glow' else .39,7.3,.42,cracks=name=='stone',bands=name in ('rock','wood','cliff') and not (edge=='strata' and name=='rock'))
        if name=='glow':
            bs=m.node_tree.nodes.get('Principled BSDF')
            bs.inputs['Emission Color'].default_value=(*color,1)
            bs.inputs['Emission Strength'].default_value=.78
        if name=='keystone':
            bs=m.node_tree.nodes.get('Principled BSDF')
            bs.inputs['Roughness'].default_value=.27
            bs.inputs['Emission Color'].default_value=(*color,1)
            bs.inputs['Emission Strength'].default_value=2.65
        if edge=='barrier' and name=='cold_glow':
            bs=m.node_tree.nodes.get('Principled BSDF')
            bs.inputs['Emission Color'].default_value=(*color,1)
            bs.inputs['Emission Strength'].default_value=1.08
        if edge=='vein' and name=='fault':
            nodes,links=m.node_tree.nodes,m.node_tree.links
            bs=nodes.get('Principled BSDF')
            co=next(n for n in nodes if n.bl_idname=='ShaderNodeTexCoord')
            uv=nodes.new('ShaderNodeVectorMath')
            uv.operation='MULTIPLY'
            uv.inputs[1].default_value=(1.7,.53,.38)
            links.new(co.outputs['Object'],uv.inputs[0])
            wobble=nodes.new('ShaderNodeTexNoise')
            wobble.inputs['Scale'].default_value=1.1
            wobble.inputs['Detail'].default_value=3
            links.new(uv.outputs[0],wobble.inputs['Vector'])
            seam=nodes.new('ShaderNodeMapRange')
            seam.inputs['From Min'].default_value=.003 if 'keystone' in palette else .008
            seam.inputs['From Max'].default_value=.020 if 'keystone' in palette else .038
            seam.inputs['To Min'].default_value=.72 if 'keystone' in palette else 1.9
            seam.inputs['To Max'].default_value=0
            distance=nodes.new('ShaderNodeMath')
            distance.operation='SUBTRACT'
            distance.inputs[1].default_value=.53
            links.new(wobble.outputs['Fac'],distance.inputs[0])
            absolute=nodes.new('ShaderNodeMath')
            absolute.operation='ABSOLUTE'
            links.new(distance.outputs[0],absolute.inputs[0])
            links.new(absolute.outputs[0],seam.inputs[0])
            bs.inputs['Emission Color'].default_value=(.028,.36,.86,1)
            links.new(seam.outputs[0],bs.inputs['Emission Strength'])
        materials[name]=m
    return materials

def angular_wood(name,a,b,r,mat,sides=8):
    axis=Vector(b)-Vector(a)
    rot=axis.to_track_quat('Z','Y')
    verts=[]
    for j,t in enumerate((0,.34,.71,1)):
        for k in range(sides):
            q=math.tau*k/sides
            radius=r*(1-.26*t)*(1+.13*math.sin(k*5+j*3))
            v=Vector(a)+axis*t+rot@Vector((math.cos(q)*radius,math.sin(q)*radius,0))
            verts.append(tuple(v))
    faces=[tuple(range(sides-1,-1,-1))]
    for j in range(3):
        for k in range(sides):
            i=j*sides+k
            n=j*sides+(k+1)%sides
            faces.append((i,n,n+sides,i+sides))
    faces.append(tuple(range(3*sides,4*sides)))
    return mesh(name,verts,faces,mat,True)

def plate_roof(x,y,z,w,d,h,angle,mat,trim):
    def point(s,t,rise):
        return (x+s*math.cos(angle)-t*math.sin(angle),y+s*math.sin(angle)+t*math.cos(angle),z+rise)
    for side in (-1,1):
        verts=[]
        for i in range(9):
            t=i/8
            for j in range(17):
                u=(j/16-.5)*w
                verts.append(point(u,side*d/2*t,h*(1-t)**1.23+.032*math.sin(u*9+t*4)*(t+.2)))
        faces=[(i*17+j,i*17+j+1,(i+1)*17+j+1,(i+1)*17+j) for i in range(8) for j in range(16)]
        roof=mesh('Swept roof',verts,faces,mat,True)
        roof.modifiers.new('Thick eave','SOLIDIFY').thickness=.097
        for j in range(18):
            u=(j/17-.5)*w
            pts=[point(u,side*d/2*t,h*(1-t)**1.23+.024) for t in [i/10 for i in range(11)]]
            strand('Reed vein',pts,.014,trim)
        strand('Eave binding',[point((j/10-.5)*w,side*d*.501,0) for j in range(11)],.038,trim)
    strand('Ridge roll',[point((j/10-.5)*w,0,h+.01) for j in range(11)],.066,trim)

def old_tree(pos,dims,pine,mat,wood,snow=None):
    x,y,z=pos
    w,d,h=dims
    ax=.12*w
    angular_wood('Weathered trunk',(x,y,z-.06),(x+ax,y,z+h*(.86 if pine else 1)),max(.08,w*.11),wood)
    for j in range(5):
        a=j*2.4
        angular_wood('Exposed root',(x+math.cos(a)*w*.45,y+math.sin(a)*d*.45,z-.015),(x,y,z+h*.14),w*.065,wood)
    for j in range(14 if pine else 17):
        a=j*2.4
        t=j/(14 if pine else 17)
        r=(1-t*.87) if pine else (.74+.24*math.sin(j*2.8))
        zz=z+h*(.30+t*.66)
        dx,dy=math.cos(a)*w*r*.47,math.sin(a)*d*r*.47
        branch=(x+dx,y+dy,zz-(h*.11 if pine else -h*.07))
        angular_wood('Crooked bough',(x+ax*t,y,zz-h*.12),branch,w*(.025 if pine else .042),wood,6)
        if mat is None: continue
        if pine:
            e=branch
            start=(x+ax*t,y,zz+h*.08)
            side=Vector((-dy,dx,0)).normalized()*r*w*.19
            a,b=Vector(start),Vector(e)
            verts=[a+side*.32,a-side*.32,b-side*.14,b+side*.14,(a+b)*.5+side,(a+b)*.5-side,(a+b)*.5+Vector((0,0,h*.10))]
            mesh('Needled bough',verts,[(0,4,3,6),(1,6,2,5),(3,2,6),(0,6,1),(1,5,2,3,4,0)],mat)
            if snow is not None:
                shale('Snow on bough',((x+e[0])*.5,(y+e[1])*.5,e[2]+h*.095),(w*r*.27,d*r*.22,h*.054),j,2,snow)
        else:
            bx,by,bz=branch
            shale('Folded canopy',(bx,by,bz),(w*(.19+.045*math.sin(j*2.4)),d*(.17+.041*math.cos(j*4.1)),h*(.075+.030*math.cos(j*1.7))),j,3,mat)
            buds=[]
            bud_faces=[]
            for leaf in range(9):
                kk=j*9+leaf
                turn=kk*2.399
                r=.58+.34*math.sin(kk*1.7)
                tx=bx+math.cos(turn)*w*.198*r
                ty=by+math.sin(turn)*d*.175*r
                tz=bz+h*(.052+.046*math.sin(kk*3.1))
                leaf_w=w*(.046+.016*math.sin(kk*2.5))
                start=len(buds)
                for i in range(6):
                    q=turn+i*math.tau/6
                    buds.append((tx+leaf_w*math.cos(q),ty+leaf_w*.79*math.sin(q),tz+leaf_w*.18*math.cos(q*3)))
                buds.append((tx-.18*leaf_w,ty,tz+leaf_w*.56))
                buds.append((tx+.19*leaf_w,ty,tz-leaf_w*.40))
                for i in range(6):
                    a2=start+i
                    b2=start+(i+1)%6
                    bud_faces.append((a2,b2,start+6))
                    bud_faces.append((b2,a2,start+7))
            mesh('Scattered leaf sprigs',buds,bud_faces,mat,True)
    if pine and mat is not None:
        column(mat,z,[(h*.78,w*.126,d*.106,0,0),(h*.88,w*.087,d*.072,.045,0),(h*.96,w*.037,d*.043,.074,-.018),(h*1.024,.011,.013,.088,-.015)],'Tapered whorl',(x+ax*.71,y),9)
        if snow is not None:
            shale('Rime gathered under leader',(x+ax*.65,y-.025,z+.863*h),(w*.091,d*.085,h*.041),3,2,snow)

def kit_shape(record,materials,seed):
    shape,x,y,z,w,d,h,yaw,name=record
    mat=materials[name]
    stone=materials.get('stone',mat)
    wood=materials.get('wood',mat)
    foliage=materials.get('foliage',mat)
    highlight=materials.get('accent',mat)
    snow=materials.get('snow',mat)
    dark=materials.get('shadow',mat)
    glow=materials.get('glow',highlight)
    a=math.radians(yaw)
    def pt(px,py,pz):
        return (x+px*math.cos(a)-py*math.sin(a),y+px*math.sin(a)+py*math.cos(a),z+pz)
    if shape in ('rift_boulder','ridge_rock'):
        side=-1 if x<0 else 1
        levels=29
        steps=40
        verts=[]
        faces=[]
        for j in range(levels):
            t=j/(levels-1)
            shell=max(.05,(1-t**4)**.45)
            hw=w*.5*shell
            hd=d*.5*shell
            for k in range(steps):
                angle=k*math.tau/steps
                u=math.cos(angle)
                depth=math.sin(angle)
                ridge=fractal(Vector((u*2.8+seed,depth*2,t*4.8)),.95,2.1,3)
                flare=1+.08*ridge+.066*math.sin(angle*7+t*11)+.048*math.sin(angle*13)
                ip=side*u
                xx=hw*flare*u
                if shape=='rift_boulder' and ip<-.18:
                    xx=side*max(-abs(x)+.45+.15*math.sin(t*10+seed),side*xx)
                yy=hd*flare*depth + .16*math.sin(t*8+seed)
                zz=h*t+.12*math.sin(angle*5+t*10)*min(1,4*t)*shell
                verts.append(pt(xx,yy,zz))
                if j:
                    a0=(j-1)*steps+k
                    a1=(j-1)*steps+(k+1)%steps
                    faces.append((a0,a1,a1+steps,a0+steps))
        faces.extend([tuple(range(steps-1,-1,-1)),tuple(range((levels-1)*steps,levels*steps))])
        mesh('Broken grey granite mass',verts,faces,mat)
    elif shape in ('fractured_pier','broken_spire'):
        levels=(0,.14,.27,.43,.58,.73,.88,1)
        steps=10
        west=shape=='fractured_pier'
        rand=random.Random(seed*173+543)
        radii=[rand.uniform(.81,1.24) for _ in range(steps)]
        verts=[]
        faces=[]
        notch=(seed%steps,(seed+1)%steps)
        for j,t in enumerate(levels):
            shell=(1.03,.96,.90,.93,.78,.59,.43,.20)[j] if west else (1.10,1.02,.81,.74,.60,.46,.30,.038)[j]
            for k in range(steps):
                angle=k*math.tau/steps
                offset=rand.uniform(-.09,.09)
                r=radii[k]+offset-(.34 if k in notch and 2<=j<=5 else 0)
                zcut=rand.uniform(-.07,.07)*min(t*8,1-t+.1)
                verts.append(pt(w*(.23*t*math.sin(seed)+.5*shell*math.cos(angle)*r),d*(.15*t+.5*shell*math.sin(angle)*r),h*max(.003,t+zcut)))
                if j:
                    b=(j-1)*steps+k
                    c=(j-1)*steps+(k+1)%steps
                    faces.extend([(b,c,c+steps),(b,c+steps,b+steps)] if (j+k)%2 else [(b,c,b+steps),(c,c+steps,b+steps)])
        faces.extend([tuple(range(steps-1,-1,-1)),tuple(range((len(levels)-1)*steps,len(levels)*steps))])
        ob=mesh('Eroded fractured pier' if west else 'Acute broken shoulder',verts,faces,mat,False)
        for other in (stone,dark): ob.data.materials.append(other)
        for poly in ob.data.polygons:
            if (poly.index//2)%steps in notch: poly.material_index=2
            elif rand.random()<.17: poly.material_index=1
    elif shape in ('rock','snow','moss'):
        shale(shape,pt(0,0,h*.38),(w*.54,d*.54,h*.59),seed,3,mat)
        if shape!='rock':
            shale('Surface drape',pt(.015,0,h*.73),(w*.53,d*.53,h*.23),seed+5,2,snow if shape=='snow' else foliage)
    elif shape in ('beam','rail'):
        angular_wood('Split timber',pt(-w/2,0,0),pt(w/2,0,h),d/2,mat)
    elif shape=='post':
        angular_wood('Raised timber',pt(0,0,0),pt(w*.07,0,h),w/2,mat,9)
    elif shape=='slab':
        cube('Dressed surface',pt(0,0,h/2),(w,d,h),mat,a)
    elif shape=='monolith':
        shale('Fractured standing slab',pt(0,0,h*.43),(w*.47,d*.52,h*.69),seed,3,mat)
        for j in range(3):
            angular_wood('Mineral seam',pt(-w*.43,-d*.21,h*(.25+j*.18)),pt(w*.43,-d*.19,h*(.27+j*.18)),.013,highlight,5)
    elif shape=='chimney':
        for j in range(5):
            formz=h*j/5
            for side in (-1,1):
                cube('Soot-dark stack masonry',pt(side*w*.29,0,formz+.085*h),(w*.42,d,.18*h),mat,a+.024*math.sin(j+side))
                cube('Alternating chimney header',pt(0,side*d*.34,formz+.085*h),(w*.18,d*.42,.18*h),stone,a)
        for side in (-1,1):
            cube('Weathered flue cap',pt(side*w*.34,0,h),(w*.34,d*1.08,.10*h),stone,a)
    elif shape in ('herbshade','drying_rack'):
        for side in (-1,1):
            for end in (-1,1):
                angular_wood('Reed canopy tied support',pt(side*w*.41,end*d*.40,-.04),pt(side*w*.41,end*d*.37,h*(.78-.07*end)),.032,wood,7)
        for j in range(7):
            k=j/6
            py=d*(k-.5)
            zz=h*(.83-.23*k)
            angular_wood('Reed weathered crosspiece',pt(-w*.49,py,zz),pt(w*.49,py,zz),.023,wood,7)
            if shape=='drying_rack' and j%2==0:
                for i in range(7):
                    u=w*(i/7-.43)
                    angular_wood('Suspended drying bundle',pt(u,py,zz),pt(u+.046,py+.045,zz-h*(.16+.08*math.sin(i))),.018,mat,6)
        if shape=='herbshade':
            for j in range(20):
                u=w*(j/19-.5)
                angular_wood('Thin shade reed',pt(u,-d*.46,h*.85),pt(u+.038,d*.49,h*.61),.010,mat,6)
    elif shape=='ginseng':
        berry=materials.get('berry',highlight)
        strand('Low ginseng stem',[pt(0,0,0),pt(.015,0,h*.62),pt(.042,0,h*.97)],.007,mat)
        for j in range(5):
            q=j*math.tau/5+.18*seed
            px,py=math.cos(q)*w*.49,math.sin(q)*d*.49
            vs=[pt(.012,0,h*.67),pt(px*.51-py*.28,py*.58+px*.21,h*.75),pt(px,py,h*.88),pt(px*.52+py*.29,py*.58-px*.21,h*.75)]
            mesh('Five leaf ginseng whorl',vs,[(0,1,2,3)],mat)
        for i in range(3):
            shale('Small red berry',pt(.048+.032*math.cos(i*2.1),.028*math.sin(i*2.1),h*(.91-i*.045)),(.017,.017,.019),i+seed,1,berry)
    elif shape=='well':
        for course in range(3):
            for i in range(9):
                th=(i+.5*(course%2))*math.tau/9
                cx=w*.40*math.cos(th)
                cy=d*.40*math.sin(th)
                shale('Rough stone well ring',pt(cx,cy,h*(.10+.096*course)),(w*.14,d*.13,h*.062),i*3+course,2,stone)
        if 'water' in materials:
            slabcentre=pt(0,0,h*.12)
            shale('Deep well water',slabcentre,(w*.38,d*.37,.026),43,2,materials['water'])
        for k in (-1,1):
            angular_wood('Well pulley support',pt(k*w*.35,0,0),pt(k*w*.35,0,h*.88),.035,wood,7)
        angular_wood('Well cross shaft',pt(-w*.40,0,h*.80),pt(w*.40,0,h*.80),.034,wood,7)
        strand('Water well draw cord',[pt(.036,0,h*.80),pt(.039,0,h*.33)],.008,highlight)
    elif shape=='pear':
        angular_wood('Gnarled pear trunk',pt(0,0,0),pt(.09,.04,h*.65),w*.09,wood,9)
        for i in range(5):
            phi=i*2.399
            u,v=w*.38*math.cos(phi),d*.40*math.sin(phi)
            crown_z=h*(.76+.12*math.cos(phi*2))
            angular_wood('Pear crown fork',pt(.04,0,h*.45),pt(u,v,crown_z),w*.04,wood,7)
            for j in range(3):
                c=pt(u+(j-1)*w*.10,v+w*.07*math.sin(j+i),crown_z+j*.05)
                shale('Asymmetric pear canopy',c,(w*.23,d*.22,h*.15),i*7+j+seed,2,mat)
                shale('Pear fruit',pt(u+(j-1)*w*.10,v-.12,crown_z-h*.105),(.033,.031,.040),i+j,1,highlight)
    elif shape=='skeleton':
        for j in range(12):
            frac=j/11
            cy=-d*.47+d*.92*frac
            swell=math.sin(math.pi*frac)
            angular_wood('Vertebral fragment',pt(-w*.048,cy,-.02),pt(w*.071,cy+.025,.058+.025*swell),.026,mat,7)
            if 0<j<10:
                reach=w*(.28+.18*swell)
                for side in (-1,1):
                    rib=[pt(side*reach*math.sin(t*2.65),cy+.075*t,h*(.08+.67*swell)*t) for t in (i/12 for i in range(13))]
                    strand('Eroded swept rib',rib,.015+(j%3)*.003,mat)
        shale('Weathered skull spall',pt(.057,d*.42,.09),(w*.21,d*.20,.12),seed+16,2,mat)
    elif shape=='frozen_fall':
        silver=materials.get('ice_silver',mat)
        vertices=[]
        faces=[]
        for j in range(15):
            t=j/14
            for i in range(16):
                u=i/15-.5
                px=w*u*(1+.11*math.sin(t*8))
                py=.14*math.cos(i*1.77)-.04*math.sin(j*.86)-(1-t)*.21
                vertices.append(pt(px,py,h*t*(.92+.07*math.cos(i*.59))))
                k=len(vertices)-1
                if j and i: faces.append((k,k-16,k-17,k-1))
        mesh('Frozen waterfall layered central curtain',vertices,faces,mat,True)
        for i in range(13):
            u=w*((i+.5)/13-.5)
            relief=d*(.19*math.cos(i*1.75)-.09*math.sin(i*.49))
            height=h*(.80+.19*math.sin(i*.91+seed)**2)
            points=[pt(u*.95,relief,-.12),pt(u,relief*.72,height*.29),pt(u+math.sin(i)*w*.04,relief-.18,height*.76),pt(u+.04,relief,height)]
            for j in range(3):
                angular_wood('Frozen flow ridge',points[j],points[j+1],w*(.065-j*.008),mat if i%4 else silver,7)
            if i%3:
                strand('Frozen fracture glint',[pt(u+.05,relief-.10,height*t) for t in (.06,.23,.42,.56,.72)],.010,silver)
    elif shape=='pole_cloth':
        angular_wood('Cairn offering tie pole',pt(0,.04,0),pt(.035,.015,h*1.39),.018,wood,7)
        for i in range(3):
            zz=h*(.88+i*.17)
            vs=[]
            for j in range(7):
                t=j/6
                for width in (-.023,.023):
                    vs.append(pt(w*.5*t+.015,width+i*.036+.022*math.sin(j+i),zz-h*(.62+i*.10)*t))
            mesh('Worn cairn cloth',vs,[(j,j+1,j+3,j+2) for j in range(0,12,2)],mat if i else highlight)
    elif shape in ('katsura','katsura_giant'):
        giant=shape=='katsura_giant'
        trunk=materials.get('bark_wet',wood)
        colors=[materials.get(key,mat) for key in ('canopy_dark','heart_leaf','canopy_gold','heart_amber')]
        rand=random.Random(seed+5513)
        clouds=[]
        for i in range(5):
            ang=i*2.399+seed*.15
            u,v=math.cos(ang),math.sin(ang)
            root=[pt(u*w*.36,-abs(v)*d*.32,h*.023),pt(u*w*.21,-abs(v)*d*.17,h*.046),pt(u*w*.06,-.1,h*.12)]
            strand('Katsura exposed root',root,.024*h,trunk)
            ht=h*(.60+.17*rand.random())
            foot=.15 if giant else .065
            raw=[(u*w*foot,v*d*(.055 if giant else .08),0),(u*w*(foot+.025),v*d*.13,h*.27),(u*w*.22,v*d*.22,h*.55),(u*w*.34,v*d*.38,ht)]
            for j in range(3):
                angular_wood('Forked katsura trunk',pt(*raw[j]),pt(*raw[j+1]),h*(.046-j*.011),trunk,10)
            for j in range(3):
                ax,ay,az=raw[2+(j==0)]
                phi=ang+(j-1)*.84
                ex,ey,ez=ax+math.cos(phi)*w*.115,ay+math.sin(phi)*d*.11,az+h*(.12+rand.random()*.07)
                angular_wood('Katsura high fork',pt(ax,ay,az),pt(ex,ey,ez),h*.013,trunk,7)
                clouds.append((ex,ey,ez))
        for i,(u,v,zz) in enumerate(clouds):
            groups=[([],[]) for j in range(4)]
            for j in range(46):
                phi=j*2.399
                rr=(j/45)**.58
                height=zz+h*.075*math.sin(phi*1.35)-rr*h*.031
                cx,cy=u+math.cos(phi)*rr*w*.175,v+math.sin(phi)*rr*d*.21
                born=.025*w*(.68+.73*rand.random())
                spin=phi+ang
                co,si=math.cos(spin),math.sin(spin)
                vs,fs=groups[(i+j)%4]
                k=len(vs)
                for lx,ly,lz in ((0,0,.12),(-.57,-.35,.26),(-1,.14,-.08),(-.66,.62,-.13),(0,1,-.54),(.66,.62,-.13),(1,.14,-.08),(.57,-.35,.26),(0,-.12,-.05)):
                    vs.append(pt(cx+born*(lx*co-ly*si),cy+born*(lx*si+ly*co),height+lz*born))
                for n in range(8):
                    fs.append((k+8,k+n,k+(n+1)%8))
            for idx,(vs,fs) in enumerate(groups):
                mesh('Folded two-lobed katsura leaves',vs,fs,colors[idx])
    elif shape in ('pine','tree','deadwood'):
        old_tree((x,y,z),(w,d,h),shape=='pine',None if shape=='deadwood' else mat,wood,materials.get('snow') if shape=='pine' else None)
    elif shape=='grass':
        for i in range(19):
            phi=i*2.399
            r=(i/19)**.56
            u,v=math.cos(phi)*w*.5*r,math.sin(phi)*d*.5*r
            hh=h*(.43+.57*rng.random())
            strand('Bent blade',[pt(u,v,0),pt(u+.02*math.sin(phi),v,hh*.69),pt(u+.11*math.cos(phi),v,hh)],.0055+i%3*.002,mat if i%4 else highlight)
    elif shape=='fern':
        for i in range(9):
            phi=i*2.4
            branch=[pt(math.cos(phi)*w*t*.55,math.sin(phi)*d*t*.55,h*(.14+math.sin(t*2.2)*.78)) for t in [j/10 for j in range(11)]]
            strand('Fern stem',branch,.008,mat)
            for j in range(2,10):
                v=Vector(branch[j])
                n=Vector((-math.sin(phi+a),math.cos(phi+a),.11))*w*.14*(1-j/12)
                mid=v+Vector(branch[j+1])-v
                mesh('Paired fern frond',[v,v+n,mid,v-n],[(0,1,2,3)],mat)
    elif shape=='candle':
        column(mat,z,[(0,w*.29,d*.29,0,0),(h*.06,w*.46,d*.46,0,0),(h*.18,w*.35,d*.35,0,0),(h*.24,w*.25,d*.25,0,0)],'Earthen candle saucer',(x,y),14)
        column(materials.get('paper',highlight),z,[(h*.18,w*.17,d*.17,0,0),(h*.65,w*.13,d*.13,.009,0),(h*.72,w*.13,d*.13,-.004,0)],'Dripped tallow',(x,y),12)
        strand('Burnt wick',[pt(0,0,h*.68),pt(.008,0,h*.79)],w*.018,dark)
        column(glow,z,[(h*.73,w*.022,d*.023,0,0),(h*.81,w*.075,d*.075,0,0),(h*.95,w*.034,d*.034,.008,0),(h,w*.006,d*.006,.014,0)],'Tallow flame',(x,y),9)
    elif shape=='roof':
        plate_roof(x,y,z,w,d,h,a,mat,highlight)
    elif shape=='hut':
        cube('Settled footing',pt(0,0,.14),(w,d,.28),stone,a)
        cube('Earth infill',pt(0,0,h*.33),(w*.91,d*.88,h*.66),mat,a)
        for u in [-w*.46,-w*.15,w*.28,w*.46]:
            angular_wood('Frame post',pt(u,-d*.46,.12),pt(u,-d*.46,h*.68),.068,wood)
        for k in range(3):
            for u in [-w*.34,w*.35]:
                cube('Inset window surround',pt(u,-d*.454,h*.34+k*.09),(w*.14,.047,.035),wood,a)
        cube('Recessed doorway',pt(w*.07,-d*.461,h*.28),(w*.20,.048,h*.45),dark,a)
        for i in range(3):
            cube('Threshold stair',pt(w*.07,-d*.50-i*.065,.05+i*.025),(w*.27,.26,.12),stone,a)
        plate_roof(*pt(0,0,h*.65),w*1.16,d*1.14,h*.42,a,highlight,wood)
    elif shape=='maru':
        for u in (-w*.47,-w*.16,w*.16,w*.47):
            cube('Stone porch seat',pt(u,0,.11),(.24,d*.88,.22),stone,a)
        for j in range(11):
            u=-w*.478+j*w*.0957
            cube('Open veranda decking',pt(u,0,h*.76),(w*.092,d,.081),wood,a)
        angular_wood('Veranda lintel front',pt(-w*.52,-d*.45,h*.51),pt(w*.52,-d*.45,h*.51),.045,wood,8)
    elif shape=='agungi':
        for u in (-w*.36,w*.36):
            shale('Hearth jamb',pt(u,0,h*.40),(w*.24,d*.51,h*.46),seed+int(u*100),2,stone)
        shale('Hearth lintel',pt(0,0,h*.79),(w*.48,d*.52,h*.22),seed+19,2,stone)
        cube('Blackened hearth mouth',pt(0,.025,h*.34),(w*.52,d*.21,h*.66),dark,a)
        for u in (-w*.14,w*.13):
            angular_wood('Hearth firewood',pt(u,-d*.76,.034),pt(u+.04,-d*.18,.074),.034,wood,7)
    elif shape in ('jar','bowl'):
        column(mat,z,[(0,w*.31,d*.31,0,0),(h*.11,w*.43,d*.43,0,0),(h*.57,w*.53,d*.53,0,0),(h*.81,w*.38,d*.38,0,0),(h*.98,w*.35,d*.35,0,0),(h,w*.42,d*.42,0,0),(h*.95,w*.31,d*.31,0,0),(h*.82,w*.28,d*.28,0,0)],'Turned ceramic',(x,y),20)
    elif shape=='wheel':
        ring=[pt(math.cos(t*math.tau)*w*.48,0,h*.5+math.sin(t*math.tau)*h*.48) for t in [j/36 for j in range(37)]]
        strand('Iron-bound rim',ring,.039,mat)
        for j in range(8):
            angular_wood('Spoke',pt(0,0,h*.5),ring[round(j/8*36)],.027,wood,6)
    elif shape=='cart':
        for j in range(6):
            v=(j/5-.5)*d
            cube('Cart deck plank',pt(0,v,h*.36+v*.19),(w,d*.14,.063),wood,a)
        for sign in (-1,1):
            for j in range(3):
                angular_wood('Broken cart rail',pt(-w*.47,sign*d*.45,h*(.42+j*.14)),pt(w*(.49-j*.09),sign*d*.47,h*(.44+j*.14)),.033,wood)
            ring=[pt(math.cos(t*math.tau)*h*.29,sign*d*.55,h*.30+math.sin(t*math.tau)*h*.29) for t in [i/32 for i in range(33)]]
            strand('Cart wheel',ring,.028,mat)
            for j in range(8):
                angular_wood('Wheel spoke',pt(0,sign*d*.55,h*.3),ring[j*4],.022,wood,6)
    elif shape=='guardian':
        shale('Weathered footing',pt(0,0,h*.091),(w*.59,d*.55,h*.13),seed,2,stone)
        column(mat,z+h*.07,[(0,w*.25,d*.22,0,0),(h*.49,w*.24,d*.21,0,0),(h*.58,w*.34,d*.26,0,0),(h*.73,w*.39,d*.32,0,0),(h*.89,w*.30,d*.28,0,0)],'Carved guardian',(x,y),13)
        for sign in (-1,1):
            shale('Ridge and brow',pt(w*.14*sign,-d*.28,h*.79),(w*.18,d*.13,h*.045),seed+sign+1,2,mat)
            shale('Carved hollow',pt(w*.17*sign,-d*.31,h*.73),(w*.066,d*.041,h*.022),seed+3,2,dark)
        shale('Carved nose',pt(0,-d*.35,h*.708),(w*.105,d*.13,h*.076),seed,2,mat)
        strand('Carved mouth',[pt((i/12-.5)*w*.52,-d*.32,h*(.63+.021*math.sin(i/12*math.pi))) for i in range(13)],w*.028,dark)
    elif shape in ('seal','rope'):
        for q in [-1,1]:
            angular_wood('Votive support',pt(q*w/2,0,0),pt(q*w/2,d*.07,h),d*.25,wood)
        strand('Twisted rope',[pt((t-.5)*w,0,h*(.98-.53*t*(1-t))) for t in [i/32 for i in range(33)]],.023,mat)
        for t in (.14,.35,.61,.85):
            u=(t-.5)*w
            zz=h*(.98-.53*t*(1-t))
            mesh('Folded talisman',[pt(u-.065,-.03,zz),pt(u+.055,-.03,zz),pt(u+.083,-.066,zz-.19),pt(u+.031,-.12,zz-.32),pt(u-.06,-.086,zz-.27)],[(0,1,2,4),(2,3,4)],highlight)
    elif shape in ('crystal','veins'):
        for j in range(6 if shape=='crystal' else 3):
            dtheta=j*2.4
            r=w*.27*(j/6)
            u,v=r*math.cos(dtheta),r*math.sin(dtheta)
            hh=h*(1-.10*j)
            column(glow if j in (0,3) else mat,z-.07,[(0,w*.22,d*.22,u,v),(hh*.59,w*.18,d*.18,u+.08,v),(hh,w*.015,d*.015,u+.16,v-.07)],'Crystal cleavage',(x,y),5+j%2)
    elif shape=='ore_seam':
        levels=[(.19,.83,.37,.67,.23),(.47,.31,.68,.12,.45),(.08,.44,.16,.43,.30)]
        for j,profile in enumerate(levels):
            points=[pt((i/4-.51)*w,-d*(.15+.16*math.sin(i*2.7+j)),h*(.28*j+z0)) for i,z0 in enumerate(profile)]
            strand('Thin buried ore seam',points,d*(.121-j*.026),mat if j==0 else stone)
            if j<2:
                u=(.2-.3*j)*w
                strand('Bifurcating mineral hairline',[points[2],pt(u,-d*.29,h*(.72+j*.14)),pt(u+w*.12,-d*.07,h*(1.03+j*.15))],d*.044,mat)
    elif shape=='mineral_seal':
        s=materials.get('keystone',glow)
        def seam(cx,cz,rx,rz,angles,reach):
            return [pt(cx+rx*math.cos(q),reach,cz+rz*math.sin(q)) for q in angles]
        def ring(cx,cz,rx,rz,reach):
            return seam(cx,cz,rx,rz,[i*math.tau/40 for i in range(41)],reach)
        edge=[(-.44,0),(.44,0),(.45,.56),(.34,.77),(.15,.90),(-.03,.94),(-.28,.85),(-.42,.72)]
        pos=[pt(u*w,span*d,v*h) for span in (.33,-.47) for u,v in edge]
        mesh('Buried basalt door',pos,[tuple(range(7,-1,-1)),tuple(range(8,16))]+[(i,(i+1)%8,(i+1)%8+8,i+8) for i in range(8)],dark)
        for j in range(13):
            lo=(.08+j*.985/13)*math.pi
            hi=(.08+(j+.90)*.985/13)*math.pi
            verts=[]
            for span in (.40,-.73):
                for q,r in ((lo,.40),(hi,.40),(hi,.54),(lo,.54)):
                    verts.append(pt(r*w*math.cos(q),d*span,h*(.53+r*.69*math.sin(q))))
            mesh('Fractured ashlar arch',verts,[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],mat if j%4 else highlight)
        for side in (-1,1):
            for j in range(5):
                k=side*w*(.465+.022*math.sin(j*3+side))
                cube('Offset dressed jamb',pt(k,-d*.22,h*(.052+.109*j)),(w*.15,d*1.13,h*.107),mat,a)
        zz=h*.425
        strand('Recessed circular lock seat',ring(0,zz,w*.319,h*.242,-d*.51),d*.115,dark)
        for track in (.925,1.075):
            strand('Chiselled rune ring',ring(0,zz,w*.277*track,h*.203*track,-d*.63),d*.036,highlight)
        for j in range(13):
            q=j*math.tau/13+.16
            cx,cz=w*.274*math.cos(q),zz+h*.205*math.sin(q)
            c,sn=math.cos(q),math.sin(q)
            variant=j%3
            glyph=[(-.066,.04),(.068,.04),(.034,-.08)] if variant==0 else [(-.079,-.03),(0,.071),(.072,-.051),(.024,-.096)] if variant==1 else [(-.07,.038),(.062,.063),(.035,-.077),(-.066,-.025)]
            strand('Cut angular ward sigil',[pt(cx+c*r-sn*t,-d*.69,cz+sn*r+c*t) for r,t in glyph],d*.021,glow if j%4==0 else highlight)
        points=[pt(0,-d*.87,zz+h*.105),pt(-w*.103,-d*.83,zz+.02),pt(-w*.060,-d*.81,zz-h*.084),pt(0,-d*.84,zz-h*.139),pt(w*.105,-d*.78,zz-h*.016),pt(w*.070,-d*.86,zz+h*.067),pt(-w*.014,-d*1.30,zz+h*.014)]
        mesh('Faceted crystal lock',points,[(i,(i+1)%6,6) for i in range(6)]+[(5,4,3,2,1,0)],s)
        strand('Crystal cleft light',[points[i] for i in (0,6,3)],d*.032,glow)
        lamp=bpy.data.lights.new('Cold lock scatter','POINT')
        lamp.color=(.17,.57,1)
        lamp.energy=34
        lamp.shadow_soft_size=.36
        source=bpy.data.objects.new('Cold lock scatter',lamp)
        source.location=pt(0,-d*2,zz)
        source['arena_sprite_light']=True
        scene.collection.objects.link(source)
    elif shape=='sealed_relic':
        blade=w*.113
        mesh('Relic catching dusk',[pt(px,py,pz) for px,py,pz in [(0,0,-.21),(-blade,-d*.12,.09),(0,-d*.25,.09),(blade,-d*.10,.09),(-blade*.83,-d*.1,h*.27),(0,-d*.22,h*.28),(blade*.87,-d*.09,h*.27),(0,d*.15,.11),(0,d*.14,h*.28)]],[(0,1,2),(0,2,3),(1,4,5,2),(2,5,6,3),(0,7,1),(0,3,7),(1,7,8,4),(7,3,6,8),(4,8,6,5)],mat)
        guard=h*.29
        strand('Understated bronze guard',[pt(-w*.52,-d*.05,guard+.105),pt(-w*.36,-d*.05,guard+.052),pt(0,0,guard),pt(w*.36,d*.03,guard+.05),pt(w*.52,d*.03,guard+.102)],d*.16,highlight)
        angular_wood('Bound relic grip',pt(0,0,guard+.005),pt(0,0,h*1.10),w*.096,dark,10)
        for i in range(7):
            z0=guard+.14+(h*.81-.15)*i/7
            strand('Faded binding seam',[pt(w*.096*math.cos(a*.653),w*.096*math.sin(a*.653),z0+.073*a/10) for a in range(11)],d*.027,wood)
        angular_wood('Silver pommel',pt(0,0,h*1.08),pt(0,0,h*1.22),w*.134,mat,10)
    elif shape=='sword':
        cube('Weathered sword tang',pt(0,0,h*.48),(w*.30,d*.31,h*.88),mat,a)
        cube('Cross guard',pt(0,0,h*.90),(w,d*.92,.051),highlight,a)
        angular_wood('Bound grip',pt(0,0,h*.91),pt(0,0,h*1.19),w*.18,wood,10)
    elif shape=='bones':
        for j in range(5):
            u,v,jj=rng.uniform(-w*.49,w*.49),rng.uniform(-d*.41,d*.41),j*.71
            longbone(x+u,y+v,jj,min(w*.73,.7))
    elif shape in ('linked_span','linked_floor'):
        count=max(3,round(w/(1.42*d)))
        for j in range(count+1):
            t=j/count
            px=(t-.5)*w
            pz=h*(t-.5)-d*(.32 if shape=='linked_floor' else 2.4)*math.sin(t*math.pi)
            a=(math.pi/2 if j%2 else 0)+.18*math.sin(j*2.63)
            points=[]
            for i in range(17):
                q=i/16*math.tau
                arc=math.sin(q)*d*.56
                points.append(pt(px+d*.94*math.cos(q),arc*math.sin(a),pz+arc*math.cos(a)))
            strand('Forged chain link',points,d*.16,mat)
    elif shape=='chain':
        for j in range(11):
            t=j/10
            u=(t-.5)*w
            zz=h*(.66+.96*(t-.5)**2)
            loop=[pt(u+.073*math.cos(q),(-1)**j*.028*math.sin(q),zz+.041*math.sin(q)) for q in (i/16*math.tau for i in range(17))]
            strand('Iron link',loop,.012,mat)
    else:
        raise ValueError(shape)

def sculpt_edge(profile,ms,k,axis,low):
    style=profile['type']
    along=axis=='x'
    def local(u,v,z):return (u,-v,z) if along else (v,-u,z)
    def form(kind,u,v,z,w,d,h,m,angle=0,seed=0):
        x,y,z=local(u,v,z)
        kit_shape([kind,x,y,z,w,d,h,angle+(0 if along else 90),m],ms,seed)
    heights=profile.get('ridges',[1.2,2.8,1.5,3.9,2.2,3.3,1.0,2.6])
    h=heights[k%len(heights)]
    if low:
        if style=='drywall' and 'coping' in profile:
            for j in range(10+k%2):
                u=-3.72+j*.76+.075*math.sin(j*2.1+k)
                form('rock',u,-.82+.12*math.sin(j+k),-.10,.78,.80,.26+.13*math.sin(j*1.8+k)**2,'stone' if j%3 else 'rock',13*math.sin(j+k),k*37+j)
                if (j+k)%4==0:form('grass',u-.11,-.53,-.012,.54,.36,.17,'reed',12*j,j+k)
            return
        if style=='barrier':
            for j in range(4):
                u=-3.31+j*2.09+.13*math.sin(j+k)
                if k<4:
                    form('slab',u,-.86,-.18,1.13,.72,.27,'stone',-34+j*13,k+j)
                    form('rail',u+.37,-.54,-.19,.68,.18,.24,'wood',21*j,k+j)
                else:
                    form('ridge_rock',u,-.67,-.15,.94,.96,.23+j%3*.18,'east',19*j,k+j)
            return
        if style=='strata':
            for j in range(3+k%3):
                u=-3.31+j*6.68/(2+k%3)
                hh=.40+.28*math.sin(j*2.8+k)**2
                form('slab',u,-.88,-.17,1.21,.69,hh,'rock',-25+9*j,k+j)
                form('ridge_rock',u+.22,-.42,-.11,.56,.89,hh*.85,'stone',16*j,k+35+j)
            return
        if style=='rampart':
            for j in range(5):
                u=-3.48+j*1.73
                form('slab',u,-1.13,-.15,.94,.64,.25+j%3*.09,'rock',45-12*j,k+j)
                if (k+j)%3:form('monolith',u+.35,-1.03,-.05,.28,.48,.52,'stone',11*j,j+k)
            return
        if style=='drywall':
            for j in range(4+k%2):
                u=-3.49+j*1.48
                form('slab',u,-.95,-.18,1.51,.82,.28+j%3*.15,'earth',-8+6*j,k+j)
                if (j+k)%2:form('grass',u-.47,-.59,.02,.52,.58,.48,'reed',8*j,k+j)
            return
        if style=='snow':
            for j in range(3+k%2):
                u=-2.94+j*2.11+.31*math.sin(j+k)
                hh=.38+.51*math.sin(j*1.41+k)**2
                form('snow',u,-.78,-.16,1.62+j%2*.29,1.62,hh,'rock',-23+14*j,k*8+j)
            return
        if style=='palisade':
            for j in range(4+k%2):
                u=-3.45+j*1.62+.32*math.sin(j+k)
                if j%2:form('grass',u,-.61,-.03,.95,.56,.48,'foliage',12*j,j*k)
                else:form('rail',u,-.67,-.12,.68,.34,.32,'wood',27*math.sin(k+j),j+k)
            return
        if style=='forest':
            for j in range(5+k%2):
                u=-3.6+j*1.45+.27*math.sin(k+j*4)
                v=-.72+.22*math.cos(j+k*3)
                form('grass',u,v,-.04,.69+j%2*.14,.60,.41+j%3*.17,'foliage',17*j,k*32+j)
                if j%2==k%2:
                    form('moss',u-.16,v+.12,-.11,.56,.49,.28,'rock',19*j,k+j)
            return
        spread=profile.get('toe',[.42,.55,.36,.31])
        for j in range(len(spread)):
            u=-3.7+(j+.5)*7.4/len(spread)
            v=.32*math.cos(k*.8+j*1.9)
            form(profile.get('toeShape','rock'),u,v,-.18,8.2*profile.get('toeGap',1)/len(spread),1.03,spread[(k+j)%len(spread)],'rock',13*math.sin(k+j),k*43+j)
        return
    if style=='megalith':
        form('slab',.14,-.49,-.18,8.40,1.15,.61,'basalt',0,k)
        for j in range(2+k%3):
            u=[-3.02,-1.66,2.91][j] if k==1 else -2.71+j*(5.4/(1+k%3))+.18*math.sin(k+j)
            hh=h*([1.24,.31,.82][j] if k==1 else .75+.31*math.sin(1.7*j+k*.66)**2)
            form('ridge_rock',u,-.61,-.17,(.76+j%2*.44) if k==1 else .90+j%2*.74,1.29,hh,'stone' if j%2 else 'rock',17*math.sin(j+k),k*11+j)
            form('slab',u,-.11,.01,.82,.65,.25,'basalt',17*math.cos(k+j),k+j)
            if j%2==0: form('slab',u+.87,-.20,.06,.77,.92,.38,'stone',24*math.sin(j+k),k+j)
    elif style=='barrier' and profile.get('cutFaces'):
        cut=profile['cutFaces']
        west=k<cut['split']
        h=(cut['westHeights'] if west else cut['eastHeights'])[k%cut['split']]
        form('rock',-.02,-1.95,-.35,8.9,2.91,1.98+h*.29,'shadow',4*math.sin(k),k+90)
        anchors=[]
        for j in range(4):
            u=-3.33+j*2.13+.27*math.sin(k*2.64+j*3.09)
            v=-.66-.34*math.cos(k*.67+j*1.31)
            hh=h*(.66+.58*math.sin(k+j*1.24)**2)
            kind='fractured_pier' if west else 'broken_spire'
            form(kind,u,v,-.23,1.69+.56*math.cos(j+k)**2,1.73,hh,'west' if west else 'hematite',-24+43*math.sin(k+j*2),k*11+j)
            form('rock',u+.2,v-.35,-.22,1.61,1.35,.42+.2*math.sin(j+k)**2,'rock',-23*j,k*7+j)
            if west:
                form('fractured_pier',u-.30,v-.55,-.25,1.07,1.10,hh*.62,'rock',24*math.sin(k-j),k*13+j+9)
                anchors.append((u,v+.61,hh*(.28+.07*math.cos(k-j))))
            else:
                for m in range(1+(k+j)%3):
                    off=(m-.55)*.27
                    form('crystal',u+off,v+.53+m*.103,.18+hh*(.17+.18*m),.27+.17*(m==0),.33,.53+hh*.22+(.19 if m==1 else 0),'orchid' if m!=1 else 'glow',(-1)**m*(17+8*j),k+j+m)
        if west:
            for j,(start,end) in enumerate(zip(anchors,anchors[1:])):
                a,b,z=start; c,d,t=end
                points=[local(a+(c-a)*u,b+(d-b)*u+.18*math.sin(math.pi*u),z+(t-z)*u-.30*math.sin(math.pi*u)) for u in (0,.2,.4,.6,.8,1)]
                strand('Weighted seal rope',points,.032,ms['wood'])
                strand('Worn rope highlight',[tuple(p[i]+(.024 if i==2 else 0) for i in range(3)) for p in points],.012,ms['paper'])
                for m in (.24,.47,.72):
                    form('seal',a+(c-a)*m,b+(d-b)*m+.19*math.sin(math.pi*m),z+(t-z)*m-.30*math.sin(math.pi*m)-.28,.23,.052,.31,'paper',-15+18*m,k+j)
    elif style=='barrier':
        if k<4:
            form('ridge_rock',-.47,-2.05,-.41,7.38,2.75,2.13+h*.48,'rock',-4*k,k)
            form('rift_boulder',-2.93+k*.16,-1.34,-.20,1.88,1.79,3.46+h*.29,'stone',23,k)
            form('ridge_rock',2.74,-1.73,-.18,2.45,2.07,3.14+h*.33,'west',-24,k+9)
            form('beam',-.42,-1.48,1.45,3.88,.50,1.11,'shadow',-13,k)
            for j in range(2+k%2):
                u=-3.35+j*2.53
                form('post',u,-.61,-.05,.19,.20,.81+.11*j,'wood',0,k+j)
                form('rail',u+.7,-.59,.58,1.32,.056,.04,'wood',3*j,k+j)
                form('seal',u+.61,-.63,.35,.19,.04,.25,'paper',23*j,k+j)
        else:
            for j in range(4):
                u=-2.98+j*1.87
                form('ridge_rock',u,-.91,.02,1.32,2.15,1.20+h*(.81+math.sin(k+j*1.86)*.45),'east',29*math.sin(j),k*11+j)
                if j%2:form('crystal',u-.3,-.30,.15,.54,.43,.68+j*.22,'glow',28*k,k+j)
    elif style=='strata':
        for j in range(2+k%2):
            width=8.31/(2+k%2)
            u=-4.1+width*(j+.5)
            height=h*(.84+.15*math.sin(k*2.7+j*1.3)**2)
            vertices=[]
            faces=[]
            for t in (0,.09,.16,.24,.33,.40,.49,.58,.68,.75,.84,.92,1):
                span=width*(.53-.09*t+.025*math.sin(t*29+j))
                v=-.96-.48*t+.21*math.sin(t*16+k)
                for du,dv in ((-span,-.65),(-span,.68),(-span*.64,.97),(span*.48,.81),(span,.62),(span,-.78)):
                    vertices.append(local(u+du+math.sin(t*4+j)*.19,v+dv,height*t-.2))
                i=len(vertices)-6
                if i:
                    faces.extend((i+p,i+(p+1)%6,i-6+(p+1)%6,i-6+p) for p in range(6))
            faces.extend(((5,4,3,2,1,0),tuple(range(len(vertices)-6,len(vertices)))))
            obj=mesh('Sheer stratified eroded cliff',vertices,faces,ms['rock'])
            obj.data.materials.append(ms['stone'])
            obj.data.materials.append(ms['shadow'])
            for i,poly in enumerate(obj.data.polygons):
                poly.material_index=1 if i//6 in (2,4,8,10) else 2 if i//6 in (3,7) else 0
            for t in profile['bands']:
                form('ridge_rock',u-.12,-.16,height*t-.13,width*.73,.56,.49,'stone',22*math.sin(j+k),k*16+j)
    elif style=='rampart':
        if k==1 and along:
            form('slab',0,-1.55,-.22,8.35,1.33,.55,'rock',0,k)
            form('slab',-2.91,-1.39,-.15,.91,1.04,5.44,'granite',-9,k)
            form('slab',2.82,-1.46,-.11,.89,1.03,5.10,'granite',19,k+4)
            form('beam',.02,-1.38,5.08,5.88,.94,.05,'facing',-4,k)
            form('beam',-1.97,-1.30,4.48,1.68,.51,.72,'stone',-16,k)
            form('beam',2.17,-1.42,5.13,1.64,.53,-.84,'stone',-11,k)
            for u in (-2.55,2.51):form('slab',u,-1.02,.25,1.32,1.06,.38,'rock',22,k)
            return
        form('slab',.06,-1.17,-.24,8.40,1.77,.73,'rock',0,k)
        left=-3.35+.56*math.cos(k*1.3)
        right=2.42+.65*math.sin(k)
        for j,u in enumerate((left,right)):
            top=h*(.67+.42*math.sin(k*.74+j*1.45)**2)
            form('monolith',u,-.84,-.15,1.09,1.12,top,'rock',-17+30*j,k)
            form('slab',u,-.77,.52,1.64,1.23,.28,'stone',-6+12*j,k)
            form('slab',u,-.82,top-.30,1.49,1.44,.30,'stone',-3+6*j,k)
        for j in range(4):
            u=-2.21+j*1.18
            hh=.71+.6*math.sin(j*1.3+k)**2
            form('slab',u,-1.26,.21,1.19,1.12,hh,'rock',7*j-13,j+k)
            if j%2:form('seal',u,-.60,.92,.18,.05,.24,'paper',13*math.sin(j+k),j+k)
    elif style=='drywall' and 'coping' in profile:
        levels,lower,upper=profile['coping']
        tree_x=profile['treeOffset'][k%len(profile['treeOffset'])]
        form('ridge_rock',-.04,-1.04,-.28,8.33,2.40,.64,'earth',3*math.sin(k),k)
        for level in range(levels):
            course=(upper-lower)*(.5+.5*math.sin(k*1.71+level))
            for j in range(11):
                u=-3.88+j*.77+(.14 if level%2 else 0)+.10*math.sin(j*2.63+k*1.43+level)
                if k==profile['brushGate'] and abs(u)<1.19 and level>0:continue
                height=(lower+course)*(.82+.29*math.sin(j*1.33+level*2+k)**2)
                form('rock',u,-.58-.05*level+.12*math.sin(j+k),.03+level*lower,.91-.05*level,.80-.087*level,height,'stone' if (j+level)%4 else 'rock',16*math.sin(j+k-2*level),k*121+level*13+j)
                if level==levels-1 and (j+k)%4==2:
                    form('moss',u+.05,-.68,lower*(levels-1)+.05,.49,.45,.24,'lichen',0,j+k)
        if k==profile['brushGate']:
            for side in (-1,1):
                form('post',side*1.16,-.70,.03,.26,.22,1.50,'wood',0,k)
            form('rail',.0,-.72,1.42,2.61,.19,.22,'wood',0,k)
            for j in range(6):
                form('beam',-.96+j*.38,-.69,1.57,.57,.15,.19,'reed',(-1)**j*11,j+k)
        if k in profile['roofBreak'] and along:
            form('hut',-1.58,-2.04,.02,2.92+(k%3)*.20,1.62,2.73+(k%3)*.29,'clay' if k%2 else 'earth',-13+5*k,k)
        for u in (tree_x,tree_x-4.45 if tree_x>0 else tree_x+4.45):
            kind='pine' if (k+(u>0))%3==1 else 'pear'
            height=profile['treeHeight'][k%len(profile['treeHeight'])]*(1.05 if u==tree_x else .85)
            form(kind,u,-1.76,.05,1.77+.11*(k%3),1.44,height,'foliage',19*math.sin(u+k),k*23+int(10*u))
        if axis==profile['terracedSide']:
            for j,z in enumerate(profile['terraceSteps'][:3]):
                v=-profile['terraceBands'][j+1]
                form('slab',.03,v,-.36+z*.13,8.15,1.76,.32+z*.41,'earth',2.3*math.sin(k+j),k+j)
                for i in range(8):
                    form('rock',-3.57+i*1.01,v+.84,-.12+z*.46,1.02,.58,.43,'rock' if i%3 else 'stone',16*math.sin(i+k),k*19+i)
    elif style=='drywall':
        if k==1 and along:
            form('slab',.07,-1.52,-.35,8.20,1.42,.50,'earth',4,k)
            form('hut',-1.68,-1.96,-.04,2.93,1.72,3.46,'clay',-22,k)
            form('pear',2.56,-1.82,-.01,1.98,1.43,4.74,'leaf',21,k)
            for j in range(4):
                u=1.2+j*.71
                form('slab',u,-.93,.04,.56,.42,.36,'stone',30-9*j,k+j)
            return
        count=len(profile['terraceSteps']) if axis==profile['terracedSide'] else 2
        for j in range(count):
            u=(j-.9)*.41
            run=min(3.85,profile['terraceBands'][j]*.68)
            rise=profile['terraceSteps'][count-1]-profile['terraceSteps'][j]
            form('slab',u,-run,-.25,7.85-j*.36,1.24,.41+rise,'earth',-2*j,k)
            for i in range(5):
                t=-3.31+i*1.58
                form('slab',t+u,-run+.54,rise-.08,1.43,.62,.36,'stone',13*math.sin(i+j+k),k*13+i+j)
                if i%2:form('grass',t+u,-run-.35,rise+.13,.59,.31,.32,'reed',17*i,i+j)
        if k%3==0:form('pear',2.18,-1.75,.09,1.77,1.35,2.48,'foliage',19,k+11)
    elif style=='snow':
        for j in range(3+k%3):
            u=-3.32+j*(6.64/(2+k%3))
            hh=h*(1.04+.48*math.cos(j*1.96+k))
            if k==0: hh=h*([.50,2.7,1.10][j])
            span=1.5+(j%2)*.67
            v=-.95+.19*math.sin(j+k)
            form('ridge_rock',u,v,-.23,span,2.26,hh,'rock',15*math.sin(j+k),k*9+j)
            form('snow',u+.09,v-.09,hh*.61,span*.79,1.65,hh*.34,'rock',-12*math.cos(j+k),k*9+j+41)
    elif style=='palisade':
        form('ridge_rock',.02,-1.44,-.29,8.38,2.06,.66,'shadow',0,k)
        groups=((-3.58,4),(-.86,5 if k%2 else 4),(1.79,5))
        for i,(start,n) in enumerate(groups):
            if k==1 and i==1: continue
            uend=start
            for j in range(n):
                u=start+j*.38+.04*math.sin(k*4+j)
                wallheight=min(h*.68,1.65)*(.64+.24*math.sin(j*1.42+k*1.37)**2)+.23
                form('post',u,-1.01+.17*math.sin(j+k),.12,.23,.25,wallheight,'wood',0,j+17*k)
                uend=u
            form('rail',(start+uend)*.5,-.85,.36,max(.4,uend-start+.38),.25,.22,'wood',-4+2*i,k+i)
            form('rail',(start+uend)*.5,-.86,.60,max(.4,uend-start+.36),.23,.17,'wood',2*i,k+i+14)
        if k%3==0:
            form('moss',2.62,-.54,-.07,2.4,1.17,.76,'rock',-9,k+41)
        else:
            form('grass',2.9,-.27,-.03,1.35,.85,.65,'foliage',27,k)
    elif style=='vein':
        if k==0 and along:
            form('ridge_rock',-2.81,-.57,-.25,1.73,1.45,4.28,'fault',-33,k)
            form('ridge_rock',-.95,-.74,-.22,1.57,1.48,.69,'rock',27,k+21)
            form('ridge_rock',.33,-.75,-.23,1.45,1.38,3.83,'fault',31,k+14)
            form('ridge_rock',2.32,-.81,-.10,1.31,1.03,.45,'rock',-42,k+41)
            form('crystal',3.18,-.44,-.09,.71,.65,2.42,'ore',33,k)
            form('slab',.10,-.74,-.25,8.05,1.09,.33,'stone',0,k)
            return
        profiles=((-3.55,1.52,.87),(-1.73,2.18,.51),(.11,1.92,1.06),(2.85,2.60,.65))
        for j,(u,span,level) in enumerate(profiles):
            hh=h*level*(.82+.28*math.sin(k*.71+j*1.28)**2)
            if k==0:
                hh*=(1.58,.62,1.85,.72)[j]
            elif k==1:
                hh*=(.38,1.44,.50,1.47)[j]
            form('ridge_rock',u,-.39,-.19,span,1.79,hh,'fault',37*math.sin(j-.7*k),k*12+j)
            form('ridge_rock',u+.21,-.48,-.25,span*.76,1.64,hh*.29,'rock',22*math.cos(j-k),k*12+j+3)
            if j%2:form('crystal',u,.24,-.11,.56,.50,max(.35,hh*.28),'ore',25*j,k+j)
    elif style=='forest' and 'cliffCuts' in profile:
        widths=profile['cliffCuts'][k%len(profile['cliffCuts'])]
        shift=-4.17
        for j,w in enumerate(widths):
            u=shift+w*.5
            shift+=w
            v=-1.65+.35*math.sin(k*2.13+j*1.46)
            z=h*(.77+.26*math.sin(k*.69+j*1.83)**2)
            form('ridge_rock',u,v,-.37,w*1.14,1.94+.42*math.cos(j+k),z,'rock' if j%2 else 'slate_wet',22*math.sin(k+j),k*23+j)
            form('moss',u+.15,v-.22,z*.84,w*.95,1.28,z*.19,'canopy_dark',-21*math.cos(k+j),k*73+j)
        for j in range(6):
            u=-3.44+j*1.37+.21*math.sin(k+j)
            form('fern',u,-.64+.19*math.sin(j*1.91+k),.01,.60+.13*(j%3),.59,.34+.10*(j%2),'heart_leaf' if (j+k)%3==1 else 'foliage',j*21,k+j)
            if (k+j)%3==0:form('moss',u,-.79,.03,.96,.83,.43,'rock',17*j,k*17+j)
        for j,u in enumerate(profile['crownOffsets'][k%len(profile['crownOffsets'])]):
            form('katsura',u,-2.24,.15,1.77+(j%2)*.38,1.78,h*.91,'foliage',14*j,k*19+j)
    elif style=='forest':
        form('moss',0,-.46,-.12,8.15,2.30,.79,'rock',0,k)
        for j in range(2+k%3):
            u=[-3.4,-2.18,2.55][j] if k==1 else -3.2+j*6.4/(1+k%3)
            height=h*([1.20,1.68,.67][j] if k==1 and along else [1.12,.58,1.35][j] if k==1 else .75+.23*math.sin(k+j)**2)
            form('katsura',u,-.83,-.03,1.6+j*.1,1.6,height,'foliage',0,k*5+j)
            form('fern',u+.28,.22,.04,.65,.55,.36,'heart_leaf',21*j,j+k)
        for j in range(6):
            form('fern',-3.6+j*1.48,.26,.06,.71,.59,.37,'foliage',j*23,k+j)
    else:
        for j in range(5):
            u=-3.5+j*1.75
            hh=h*(.61+.39*math.sin(k+j*.85)**2)
            form('rock',u,-.22,-.21,2.56,2.2,hh,'rock',12*math.sin(k+j),k*5+j)
            if j%2:form('rock',u,.31,-.13,1.15,.95,hh*.29,'stone',0,k+j)

def kit_walls(profile,ms,modern=False):
    global rock
    rock=ms['rock']
    edge=profile['type']
    for k in range(cliff_variants):
        for axis in ('x','y'):
            along=axis=='x'
            def local(u,v,z): return (u,-v,z) if along else (v,-u,z)
            def angle(): return 0 if along else 90
            for low in (False,True):
                if modern:
                    sculpt_edge(profile,ms,k,axis,low)
                elif edge in ('palisade','drywall'):
                    for j in range(12):
                        u=-3.78+j*.687
                        x,y,z=local(u,.23*math.sin(j*3+k),-.13)
                        shale('Earth bank',(x,y,z),(.61,.52,.29) if along else (.52,.61,.29),k*12+j,2,ms.get('stone',rock))
                    if edge=='palisade':
                        for j in range(16):
                            u=-3.89+j*.514
                            x,y,z=local(u,.09*math.sin(j*3+k),0)
                            h=(.33+.34*rng.random()) if low else (1.75+.76*rng.random()+.45*math.sin(j*.67+k))
                            kit_shape(['post',x,y,z,.32,.32,h,0,'wood'],ms,j+k)
                        for ybar in ([.25] if low else [.43,1.19]):
                            x,y,z=local(0,.13,ybar)
                            kit_shape(['beam',x,y,z,8.15,.17,.09,angle(),'wood'],ms,k)
                    else:
                        for j in range(15):
                            x,y,z=local(-3.85+j*.55,rng.uniform(-.11,.11),.18)
                            shale('Dry stone footing',(x,y,z),(.38,.41,.26),j+k,2,ms['stone'])
                            if not low:
                                shale('Dry stone coping',(x,y,z+.28),(.37,.36,.22),j+k*8,2,ms['stone'])
                        if not low:
                            for j in range(3):
                                x,y,z=local(-2.5+j*2.5,-.8,.09)
                                kit_shape(['tree',x,y,z,1.7,1.4,2.7+.11*k,0,'foliage'],ms,j+k)
                elif not low:
                    escarpment(k,along,edge,ms.get('glow') if edge=='vein' else None)
                    if edge=='snow':
                        for j in range(9):
                            x,y,z=local(-3.9+j*.97,-.26,3.4+.16*math.sin(j+k))
                            shale('Snow cornice',(x,y,z),(.59,.61,.22),k+j,2,ms['snow'])
                    if edge=='forest':
                        for j in range(4):
                            x,y,z=local(-3.35+j*2.17,-.53,2.8)
                            kit_shape(['tree',x,y,z,1.7,1.6,2.0+.13*k,0,'foliage'],ms,k+j)
                    if edge in ('barrier','vein','rampart'):
                        for j in range(2+(k%2)):
                            x,y,z=local(-2.5+j*2.23,1.06,.23+j*.16)
                            kit_shape(['crystal' if edge!='rampart' else 'monolith',x,y,z,.36,.35,.62+.22*rng.random(),0,'accent' if edge!='rampart' else 'stone'],ms,j)
                    if edge=='megalith':
                        for j in range(3):
                            x,y,z=local(-3.0+j*2.89,.20,1.9)
                            kit_shape(['monolith',x,y,z,.82,.67,2.3+.29*rng.random(),0,'stone'],ms,j)
                else:
                    for j in range(16):
                        u=-3.96+j*.51+rng.uniform(-.10,.10)
                        x,y,z=local(u,.15*math.sin(k+j),-.055)
                        kit_shape(['snow' if edge=='snow' else 'moss' if edge=='forest' else 'rock',x,y,z,.66,.78,.32+.25*rng.random(),0,'rock'],ms,j+k)
                sprite('wall_'+('low_' if low else '')+axis+str(k))
    for corner,h in [('inner',2.5),('outer',.45)]:
        for j in range(5):
            kit_shape(['rock',rng.uniform(-.35,.35),rng.uniform(-.35,.35),0,.62,.54,h*(1-j*.10),0,'rock'],ms,j)
        sprite('wall_corner_'+corner)

def shared_kit(rows):
    settings={r['kind']:json.loads(r['spec']) for r in rows if r['kind'] in ('palette','edge','round2')}
    round2=settings.get('round2')
    if round2 and round2.get('sun'):
        key=next(o for o in scene.objects if o.name=='Warm upper-left key')
        style=round2['sun']
        key.rotation_euler=Vector(style['direction']).to_track_quat('-Z','Y').to_euler()
        key.data.color=style['color']
        key.data.energy=style['energy']
        other=next(o for o in scene.objects if o.name=='Cool rim')
        if 'fillColor' in style: other.data.color=style['fillColor']
    edge=settings['edge']['type']
    if edge=='strata':
        for ob in scene.objects:
            if ob.type!='LIGHT': continue
            ob.data.angle=.72
            if ob.name=='Warm upper-left key':
                ob.data.energy=2.76
                ob.data.color=(1,.87,.71)
            else:
                ob.data.energy=1.30
                ob.data.color=(.66,.76,.90)
    ms=kit_palette(settings['palette'],edge)
    kit_walls(settings['edge'],ms,bool(round2))
    for r in rows:
        if r['kind']!='prop': continue
        for i,record in enumerate(json.loads(r['spec'])):
            kit_shape(record,ms,i)
        sprite(r['key'],int(r['layer']))
    if round2:
        return round2
    column(ms['stone'],0,[(0,.40,.40,0,0),(.20,.44,.44,0,0),(.29,.32,.32,0,0),(.82,.24,.24,0,0),(.95,.36,.36,0,0)],'Stone lantern foot',sides=8)
    bowl(0,0,.90,.51,ms['metal'])
    for j in range(6):
        a=j*math.pi/3
        column(ms['metal'],.95,[(0,.04,.04,0,0),(.25,.039,.039,.2*math.cos(a),.2*math.sin(a))],'Iron lip brace',(.28*math.cos(a),.28*math.sin(a)))
    sprite('brazier')

def front_art():
    data_path=root/'data'/'arena-front.csv'
    configs={r['kit']:json.loads(r['spec']) for r in csv.DictReader(data_path.open(encoding='utf-8'))}
    cfg=configs[kit]
    if kit=='cave7':
        materials={'rock':rock,'stone':stone,'wet':wet,'shadow':rock}
    else:
        with (root/'data'/f'arena-kit-{kit}.csv').open(encoding='utf-8-sig',newline='') as f:
            art={r['kind']:json.loads(r['spec']) for r in csv.DictReader(f) if r['kind'] in ('palette','round2','edge')}
        materials=kit_palette(art['palette'],art['edge']['type'])
        light=art.get('round2',{}).get('sun')
        if light:
            ob=scene.objects['Warm upper-left key']
            ob.rotation_euler=Vector(light['direction']).to_track_quat('-Z','Y').to_euler()
            ob.data.color=light['color']
            ob.data.energy=light['energy']
            if light.get('fillColor'):scene.objects['Cool rim'].data.color=light['fillColor']
    style=cfg['style']
    crown=cfg['join']
    base_mat,cap_mat,trim_mat=(materials[k] for k in cfg['materials'])
    base=cfg['base']
    cap=cfg['cap']
    variants=len(cfg['heights'])
    cap_detail=cfg['trim']
    scene.cycles.samples=cfg['samples']
    new={}
    def iso(points):
        return [[round(Vector(v).dot(right)*ppm,3),round(-Vector(v).dot(up)*ppm,3)] for v in points]
    sys.path.insert(0,str(Path(__file__).resolve().parent))
    from arena_front_mask import exposed_face
    from array import array
    def finish(key,bottom):
        screen=iso(bottom)
        sprite(key)
        w,h,ax,ay,_=meta[key]
        rendered=bpy.data.images.load(str(out/f'{kit}_{key}.png'),check_existing=False)
        wi,hi=rendered.size
        channels=array('f',[0])*(wi*hi*4)
        rendered.pixels.foreach_get(channels)
        face=exposed_face([[round(x+ax,3),round(y+ay,3)] for x,y in screen],
                           wi,hi,lambda x,y: channels[((hi-1-y)*wi+x)*4+3]>=108/255,cfg['rim'],cfg['maskStep'])
        bpy.data.images.remove(rendered)
        new[key]={'size':[w,h,ax,ay],'face':face}
    def limit(axis,ends,cross):
        for o in scene.objects:
            if o.type!='MESH':continue
            transform=o.matrix_world
            inv=transform.inverted_safe()
            for v in o.data.vertices:
                q=transform@v.co
                if axis=='x': q.x=max(-ends,min(ends,q.x));q.y=max(-cross,min(.5,q.y))
                elif axis=='y': q.y=max(-ends,min(ends,q.y));q.x=max(-.5,min(cross,q.x))
                else:q.x=max(-.5,min(.5,q.x));q.y=max(-.5,min(.5,q.y))
                v.co=inv@q
    def layer_strip(frame, us, profile, mat, name):
        verts=[frame(u,v,z) for u,(b,t) in zip(us,profile) for v,z in [(-.45,b),(-.39,t),(.49,t+.053),(.50,b)]]
        faces=[(0,1,2,3)]
        for i in range(len(us)-1):
            left=i*4;right=left+4
            for k in range(4):
                kk=(k+1)%4
                faces.append((left+k,right+k,right+kk,left+kk))
        n=(len(us)-1)*4
        faces.append((n,n+3,n+2,n+1))
        obj=mesh(name,verts,faces,mat)
        if frame(1,0,0)[0]<frame(0,0,0)[0] or frame(0,1,0)[0]<frame(0,0,0)[0]:
            bpy.context.view_layer.objects.active=obj
            bpy.ops.object.select_all(action='DESELECT')
            obj.select_set(True)
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.mesh.normals_make_consistent(inside=False)
            bpy.ops.object.mode_set(mode='OBJECT')
        return obj
    for axis in ('x','y'):
        for i in range(variants*(2 if cfg.get('split') is not None else 1)):
            k=i%variants
            side=0 if i<variants else 1
            jitter=random.Random(cfg['seed']+i+('xy'.index(axis)*1439))
            def frame(u,v,z):
                return (u,v,z) if axis=='x' else (-v,-u,z)
            radius=cliff_span/2
            count=cfg['segments']
            us=[-radius+2*radius*j/count for j in range(count+1)]
            heights=[crown+(cfg['heights'][k]-crown)*math.sin(math.pi*j/count)**.65+jitter.uniform(-.13,.13)*math.sin(math.pi*j/count) for j in range(count+1)]
            wall_mat=materials['west' if side==0 else 'east'] if style=='barrier' else base_mat
            layer_strip(frame,us,[(-.19,h-cap) for h in heights],wall_mat,'Continuous front face')
            layer_strip(frame,us,[(h-cap-.035,h) for h in heights],cap_mat,'Lit rim')
            for j in range(count):
                u=(us[j]+us[j+1])*.5
                h=(heights[j]+heights[j+1])*.5
                wide=(us[j+1]-us[j])*.61
                z=h*.49
                for row in range(cfg['courses']):
                    z1=.17+(h-.26)*(row+.48)/cfg['courses']
                    v=-.345+jitter.uniform(-.07,.039)
                    thick=.24+jitter.uniform(-.024,.03)
                    mx,my,mz=frame(u+.15*math.sin(row*1.7+j),v,z1)
                    shale('Weathered masonry' if style in ('masonry','dry') else 'Stratified broken ledge',(mx,my,mz),
                        (wide,thick,h/(2.05*cfg['courses'])) if axis=='x' else (thick,wide,h/(2.05*cfg['courses'])),
                        k*47+j*3+row,2,wall_mat if (row+j)%4 else trim_mat)
                if style=='palisade':
                    for off in (-.24,.22):
                        x,y,z=frame(u+off,.09,-.05)
                        k1=h+jitter.uniform(-.03,.16)
                        column(trim_mat,z,[(0,.25,.24,0,0),(k1*.84,.24,.23,.025,0),(k1,.19,.19,.029,0),(k1+.15,.024,.018,.065,0)],'Sharpened weathered logs',(x,y),sides=7)
                elif style=='snow':
                    x,y,z=frame(u,.10,h-.04)
                    shale('Irregular drift',(x,y,z),(wide,.39,.13) if axis=='x' else (.39,wide,.13),j+k*13,2,cap_mat)
                elif style in ('forest','dry') and j%2==0:
                    x,y,z=frame(u,.17,h-.02)
                    key='fern' if style=='forest' else 'grass'
                    kit_shape([key,x,y,z,.54,.63,cap_detail,31*j,cfg['materials'][2]],materials,j+k)
                    if style=='forest':
                        a=frame(u-.38,.12,h-.12)
                        b=frame(u+.47,-.11,h+.03)
                        angular_wood('Fallen wet trunk',a,b,.13,materials['bark_wet'])
                elif style in ('masonry','megalith') and j in (2,count-2) and (style=='masonry' or (k+j)%4==0):
                    x,y,z=frame(u,.02,h-.52)
                    column(trim_mat,z,[(0,.24,.23,0,0),(.62,.24,.23,0,0),(.74,.17,.16,0,0)],'Boundary marker',(x,y),sides=7)
                elif style=='cave' and (k+j)%3==0:
                    x,y,z=frame(u,.06,h-.62)
                    column(trim_mat,z,[(0,.27,.23,0,0),(.40,.17,.18,.03,-.01),(.71,.084,.08,.046,0),(1.01,.012,.019,.079,.03)],'Calcite stalagmite',(x,y),sides=8)
                elif style=='barrier' and side==1 and j%2==0:
                    x,y,z=frame(u,.05,h-.42)
                    kit_shape(['crystal',x,y,z,.22,.23,.70,17*j,'orchid'],materials,j+k)
                elif style=='vein' and j%3==0:
                    points=[frame(u+wide*(f-.5),-.43,h*(.29+f*.27+.05*math.sin(6*f))) for f in (0,.27,.51,.73,1)]
                    strand('Subtle ore branch',points,.026,materials['glow'])
            if style in ('masonry','barrier') and (style=='masonry' or not side):
                for j in range(0,count,2):
                    points=[frame(us[j]+(us[j+2]-us[j])*t,-.45,heights[j]-.31-.28*math.sin(math.pi*t)) for t in (0,.2,.4,.6,.8,1)]
                    strand('Sagging chain' if style=='masonry' else 'Seal rope',points,.040,materials['metal' if style=='masonry' else 'wood'])
            if style=='palisade':
                beam_y=frame(0,-.32,.43)
                ang=0 if axis=='x' else 90
                kit_shape(['beam',*beam_y,cliff_span,.16,.13,ang,'wood'],materials,k)
            limit(axis,radius,.5)
            cut_bottom=[frame(u,-.46,base) for u in us]
            finish(f'wall_front_{axis}{i}',cut_bottom)
    for corner,sign in [('e',1),('s',0),('w',-1)]:
        h=cfg['corners'][('e','s','w').index(corner)]
        mat=materials['west' if corner=='w' else 'east'] if style=='barrier' else base_mat
        cube('Corner load bearing core',(0,0,(h-cap)*.5-.1),(.97,.98,h-cap+.2),mat)
        for j in range(cfg['courses']+1):
            z=(h-cap)*(j+.40)/(cfg['courses']+1)
            shale('Corner bond',(0,-.04,z),(.49,.49,h/(2.3*(cfg['courses']+1))),j*37+sign,2,mat if j%3 else trim_mat)
        shale('One continuous shoulder',(0,0,h-cap*.58),(.52,.52,cap),11+sign,2,cap_mat)
        if style=='palisade':
            for x,y in [(-.29,-.24),(.22,-.31),(.01,.26)]:
                column(trim_mat,.22,[(0,.23,.24,0,0),(h-.3,.22,.22,0,0),(h-.05,.018,.018,.07,0)],'Corner palisade post',(x,y),sides=7)
        if style=='cave':
            column(trim_mat,h-.7,[(0,.25,.23,0,0),(.47,.17,.18,.033,.01),(.75,.028,.031,.054,.04)],'Corner stalagmite',(0,.08),sides=8)
        limit('corner',.5,.5)
        outline=[(-.5,-.5),(.5,-.5),(.5,.5)]
        finish('wall_front_corner_'+corner,[(x,y,base) for x,y in outline])
    p=root/'src'/'client'/'arena-front-data.ts'
    header="import type { FrontAtlas } from './arena-front.ts';\nexport const ARENA_FRONT_DATA: Record<string,FrontAtlas> = "
    old=p.read_text(encoding='utf8').strip()
    table=json.loads(old.removeprefix(header).removesuffix(';'))
    table[kit]={'variants':variants,'split':cfg.get('split'),'cut':cfg['cut'],'drop':cfg.get('drop'),'sprites':new}
    p.write_text(header+json.dumps(table,separators=(',',':'),sort_keys=True)+';\n',encoding='utf8',newline='\n')


if '--front' in sys.argv:
    front_art()
    print(f'ARENA_FRONT_SECONDS {time.perf_counter()-started:.2f}',flush=True)
    sys.exit(0)

round2=None
kit_path=root/'data'/f'arena-kit-{kit}.csv'
if kit_path.is_file():
    with kit_path.open(encoding='utf-8-sig',newline='') as kit_file:
        round2=shared_kit(list(csv.DictReader(kit_file)))
elif spec['stage']==7:
    old_cave_kit()
else:
    raise FileNotFoundError(kit_path)
extent=round2.get('edgeDepth',10) if round2 else 4
margin=math.ceil(extent*width/chunk) if round2 else 1
chunks=[f'{x}_{y}' for y in range(-margin,math.ceil(size*height/chunk)+margin) for x in range(-margin,math.ceil(size*width/chunk)+margin) if abs((x+.5)*chunk-ox)/width+abs((y+.5)*chunk-oy-size*height/2)/height < size/2+extent+chunk/(2*width)+chunk/(2*height)]
sprite_json=json.dumps(meta,separators=(',',':'))
ground_json=json.dumps(dict(chunk=chunk,ox=ox,oy=oy,chunks=chunks),separators=(',',':'))
(root/'src'/'client'/'arena-atlases'/f'{kit}.ts').write_text(f'export const ARENA_SPRITES: Record<string, [number, number, number, number, number]> = {sprite_json};\n\nexport const ARENA_GROUND = {ground_json};\n\nexport const CLIFF_SPAN = {cliff_span};\nexport const CLIFF_VARIANTS = {cliff_variants};\n',encoding='utf-8',newline='\n')
if round2:
    atlas=root/'src'/'client'/'arena-atlases'/f'{kit}.ts'
    with atlas.open('a',encoding='utf-8',newline='\n') as f:
        client={n:round2[n] for n in ('flat','flatStride','shadow','ambient','air','airTint','pulse','lightKeys','overhang','wallFeature','spindrift','splitWall','lightTints','smoke','mistBand') if n in round2}
        f.write('\nimport type { Round2Art } from "../arena-atlas.ts";\n\nexport const ARENA_ROUND2: Round2Art = '+json.dumps(client,separators=(',',':'))+';\n')
print(f'ARENA_RENDER_SECONDS {time.perf_counter()-started:.2f}',flush=True)
