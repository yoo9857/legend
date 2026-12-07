# 블렌더 캐릭터 모델 -> 게임용 사선 스프라이트 PNG (8방향).
# 사용:  blender -b <모델.blend> --python-exit-code 1 --python tools/render_sprites.py -- <캐릭터이름> <출력폴더>
# 예:    blender -b blade_master.blend --python tools/render_sprites.py -- blade C:/legend/public/assets
#
# 규격(docs/에셋제작지시서.md): 정사영, 위에서 30° 내려다봄, 투명 배경, 256x256, 빛은 왼쪽 위.
# 발(피벗)은 프레임 가운데, 아래에서 14% 지점(앞으로 뻗은 칼, 옷자락 여백). 게임(sprites.ts)도 같은 값을 쓴다.
# 방향 번호: 0 아래(정면) 1 왼쪽아래 2 왼쪽 3 왼쪽위 4 위(뒷모습) 5 오른쪽위 6 오른쪽 7 오른쪽아래
import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
NAME = argv[0] if argv else 'hero'
OUT = argv[1] if len(argv) > 1 else os.path.dirname(bpy.data.filepath)
SIZE = 256
ELEV = math.radians(30)
FOOT = 0.14

scene = bpy.context.scene

# 정지 자세 액션이 있으면 그 자세로(README: "Hero pose" 액션, 프레임 1)
for ob in scene.objects:
    if ob.type == 'ARMATURE':
        ob.data.pose_position = 'POSE'
        act = next((a for a in bpy.data.actions if 'pose' in a.name.lower()), None)
        if act:
            ob.animation_data_create()
            ob.animation_data.action = act
scene.frame_set(1)

# 렌더에 쓸 물체: 보이는 메시만
meshes = [o for o in scene.objects if o.type == 'MESH' and not o.hide_render and o.visible_get()]
if not meshes:
    raise SystemExit('보이는 메시가 없습니다')

# 기존 카메라와 빛은 끈다
for o in scene.objects:
    if o.type in ('CAMERA', 'LIGHT'):
        o.hide_render = True

# 전체 크기(월드 좌표 경계 상자)
dg = bpy.context.evaluated_depsgraph_get()
pts = []
for o in meshes:
    ev = o.evaluated_get(dg)
    pts += [ev.matrix_world @ Vector(c) for c in ev.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
foot = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
height = hi.z - lo.z
reach = max(hi.x - lo.x, hi.y - lo.y, height)

# 모든 물체를 하나의 빈 물체에 붙여 통째로 돌린다
pivot = bpy.data.objects.new('sprite_pivot', None)
scene.collection.objects.link(pivot)
pivot.location = foot
roots = {o for o in scene.objects if o.parent is None and o is not pivot and o.type not in ('CAMERA', 'LIGHT')}
for o in roots:
    mw = o.matrix_world.copy()
    o.parent = pivot
    o.matrix_world = mw

# 카메라: 정사영, 30° 내려다봄. 화면 크기는 모든 방향에서 같게(가장 넓은 폭 기준)
cam_data = bpy.data.cameras.new('sprite_cam')
cam_data.type = 'ORTHO'
cam_data.ortho_scale = reach * 1.15
cam = bpy.data.objects.new('sprite_cam', cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
dist = reach * 4
# 카메라는 -Y 쪽(정면)에서 본다. 정면 = 모델이 -Y 를 보는 방향(블렌더 관례)
cam.location = foot + Vector((0, -dist * math.cos(ELEV), dist * math.sin(ELEV)))
cam.rotation_euler = (math.radians(90) - ELEV, 0, 0)
cam_data.shift_y = 0.5 - FOOT  # 발(피벗)이 화면 아래 FOOT 지점에 오게


def add_light(name, kind, energy, rot):
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy
    lob = bpy.data.objects.new(name, ld)
    lob.rotation_euler = rot
    scene.collection.objects.link(lob)


# 빛: 왼쪽 위 해 + 약한 채움 빛
add_light('key', 'SUN', 3.5, (math.radians(50), 0, math.radians(-40)))
add_light('fill', 'SUN', 0.8, (math.radians(60), 0, math.radians(140)))
if scene.world is None:
    scene.world = bpy.data.worlds.new('w')
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes.get('Background')
if bg:
    bg.inputs[0].default_value = (0.35, 0.33, 0.42, 1)
    bg.inputs[1].default_value = 0.6

r = scene.render
engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
r.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in engines else 'BLENDER_EEVEE'
r.resolution_x = r.resolution_y = SIZE
r.resolution_percentage = 100
r.film_transparent = True
r.image_settings.file_format = 'PNG'
r.image_settings.color_mode = 'RGBA'

os.makedirs(os.path.join(OUT, NAME), exist_ok=True)
# 방향 d: 화면에서 캐릭터가 바라보는 쪽. 0 = 정면(카메라 쪽), 2 = 화면 왼쪽, 6 = 화면 오른쪽.
for d in range(8):
    pivot.rotation_euler = (0, 0, math.radians(-45 * d))
    path = os.path.join(OUT, NAME, f'idle_{d}_00.png')
    r.filepath = path
    bpy.ops.render.render(write_still=True)
    print('렌더:', path)
print(f'완료: {NAME} 8방향, 화면 높이 대비 키 {height / (reach * 1.15):.2f}')
