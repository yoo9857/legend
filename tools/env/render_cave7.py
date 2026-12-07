import bpy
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

def escarpment(k, along_x):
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
                z=-.16+t*(crest*.83)+.10*noise*t
                seam=math.sin(t*math.tau*(3.3+.22*k)+2.6*s+.18*math.sin(u*2)+k*.5)
                layer=.27*max(0,seam)**4-.16*max(0,-seam)**2
                split=.22*math.sin(u*3.9+t*1.8+k)+.10*math.sin(u*8.7-t*2.1)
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
    scene.render.filepath=str(out/('cave7_'+name+('.png' if format=='PNG' else '.jpg')))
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
        if obj.type=='MESH':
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

for j in range(5):
    longbone(rng.uniform(-.44,.44),rng.uniform(-.35,.35),rng.uniform(0,3),rng.uniform(.57,1.03))
sprite('bones',0)
def skull():
    shale('Brain case',(-.12,.10,.20),(.35,.30,.18),2,3,bone)
    for side in (-1,1):
        x=side*.23
        shale('Zygomatic arch',(x,-.12,.16),(.12,.23,.11),4,2,bone)
        shale('Eye socket',(x,-.126,.255),(.088,.10,.063),3,2,iron)
        column(bone,.01,[(0,.022,.025,0,-.03),(.18,.064,.059,0,0)],'Canine',(side*.145,-.40))
    shale('Short muzzle',(0,-.31,.19),(.20,.18,.10),4,2,bone)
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
def bowl(x,y,z,r,material):
    column(material,z,[(0,r*.37,r*.37,0,0),(.32*r,r*.78,r*.78,0,0),(.54*r,r,r,0,0),(.59*r,r*1.03,r*1.03,0,0),(.52*r,r*.88,r*.88,0,0),(.19*r,r*.52,r*.52,0,0)],'Cast bowl',(x,y),32)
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
chunks=[f'{x}_{y}' for y in range(-1,math.ceil(size*height/chunk)+1) for x in range(-1,math.ceil(size*width/chunk)+1) if abs((x+.5)*chunk-ox)/width+abs((y+.5)*chunk-oy-size*height/2)/height < size/2+4+chunk/(2*width)+chunk/(2*height)]
sprite_json=json.dumps(meta,separators=(',',':'))
ground_json=json.dumps(dict(chunk=chunk,ox=ox,oy=oy,chunks=chunks),separators=(',',':'))
(root/'src'/'client'/'cave7-assets.ts').write_text(f'export const CAVE_SPRITES: Record<string, [number, number, number, number, number]> = {sprite_json};\n\nexport const CAVE_GROUND = {ground_json};\n\nexport const CLIFF_SPAN = {cliff_span};\nexport const CLIFF_VARIANTS = {cliff_variants};\n',encoding='utf-8')
print(f'CAVE7_RENDER_SECONDS {time.perf_counter()-started:.2f}',flush=True)
