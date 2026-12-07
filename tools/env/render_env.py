# Render env kit objects to iso 2:1 sprites + collision occupancy (game coords: x=X, y=-Y, 1 tile = 1 m).
# usage: blender -b env_kit_v2.blend --python render_env.py -- OUTDIR [name ...]
import bpy, math, json, os, sys
import numpy as np
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]; only = set(argv[1:])
os.makedirs(OUT, exist_ok=True)
PPM = 2 * 32 / math.sqrt(0.5) / 1.0 * 1.0  # 1x: 45.25 px/m ; we render at 2x
PPM = 2 * (32 / math.sqrt(0.5))
R = Vector((math.sqrt(0.5), math.sqrt(0.5), 0))           # screen right
U = Vector((-0.5 * math.sqrt(0.5), 0.5 * math.sqrt(0.5), math.sqrt(3) / 2))  # screen up
F = R.cross(U) * -1                                         # forward (into screen)

ROT4 = [0, 90, 180, 270]; ROT2 = [0, 90]
ROTS = {}
for n in ['bld_house_choga', 'bld_house_giwa', 'bld_house_giwa_L', 'bld_house_ruined', 'bld_tavern_jumak', 'bld_forge', 'bld_stable_ox', 'bld_mill_waterwheel']: ROTS[n] = ROT4
for n in ['bld_gate_village', 'bld_compound_gate', 'prop_fence_straight', 'prop_wall_stone', 'prop_palisade_section', 'prop_barrier_ropes', 'prop_bridge_stone', 'prop_bridge_wood', 'prop_signpost', 'prop_hand_cart', 'prop_onggi_row', 'prop_straw_bundles', 'prop_woodpile', 'prop_jangseung_pair', 'prop_market_stall', 'prop_drying_rack', 'prop_tree_dead', 'veg_bush', 'veg_grass_clump', 'prop_rock_a', 'prop_grave_mound']: ROTS[n] = ROT2
ROTS['prop_tree_pine'] = [0, 90, 180]

sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
sc.cycles.samples = 28; sc.cycles.use_denoising = True
sc.cycles.max_bounces = 4; sc.cycles.transparent_max_bounces = 24
sc.render.film_transparent = True
sc.view_settings.view_transform = 'AgX'
try: sc.view_settings.look = 'AgX - Medium High Contrast'
except Exception: pass
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
# world: dim cool sky
w = sc.world or bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
bg = w.node_tree.nodes.get('Background')
for l in list(bg.inputs['Color'].links): w.node_tree.links.remove(l)
bg.inputs['Color'].default_value = (0.11, 0.12, 0.16, 1); bg.inputs['Strength'].default_value = 1.6
sc.view_settings.exposure = 0.6
for o in list(sc.objects):
    if o.type in ('LIGHT', 'CAMERA'): bpy.data.objects.remove(o)
def sun(name, energy, color, rot, angle):
    d = bpy.data.lights.new(name, 'SUN'); d.energy = energy; d.color = color; d.angle = math.radians(angle)
    o = bpy.data.objects.new(name, d); o.rotation_euler = rot; sc.collection.objects.link(o)
# key light from screen top-left (world -X side), warm dusk
sun('Key', 5.0, (1.0, 0.78, 0.58), (math.radians(45), 0, math.radians(-26.6)), 4)
sun('Fill', 1.0, (0.55, 0.65, 0.95), (math.radians(60), 0, math.radians(150)), 25)
cd = bpy.data.cameras.new('Cam'); cam = bpy.data.objects.new('Cam', cd); sc.collection.objects.link(cam); sc.camera = cam
cd.type = 'ORTHO'; cd.sensor_fit = 'HORIZONTAL'; cd.clip_end = 1000
cam.rotation_euler = (math.radians(60), 0, math.radians(45))

objs = [o for o in bpy.data.objects if o.type == 'MESH']
meta = {}
mp = os.path.join(OUT, 'meta.json')
if os.path.exists(mp): meta = json.load(open(mp))

def occupancy(o, res=0.25, zlo=0.08, zhi=1.7):
    """sample triangles -> cells (game coords) with geometry in [zlo, zhi]; fill enclosed holes."""
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    if n == 0: return None
    V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
    T = np.empty(n * 3, np.int32); me.loop_triangles.foreach_get('vertices', T); T = T.reshape(-1, 3)
    M = np.array(o.matrix_world, np.float32)
    V = V @ M[:3, :3].T + M[:3, 3]
    A, B, C = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    area = 0.5 * np.linalg.norm(np.cross(B - A, C - A), axis=1)
    cnt = np.clip((area / (res * res * 0.25)).astype(int) + 3, 3, 4000)
    idx = np.repeat(np.arange(n), cnt)
    r1 = np.random.rand(len(idx)).astype(np.float32); r2 = np.random.rand(len(idx)).astype(np.float32)
    s = np.sqrt(r1)
    P = (1 - s)[:, None] * A[idx] + (s * (1 - r2))[:, None] * B[idx] + (s * r2)[:, None] * C[idx]
    P = np.concatenate([P, A, B, C])
    P = P[(P[:, 2] >= zlo) & (P[:, 2] <= zhi)]
    o.to_mesh_clear()
    if len(P) == 0: return None
    gx = P[:, 0]; gy = -P[:, 1]
    x0 = math.floor(gx.min() / res) * res; y0 = math.floor(gy.min() / res) * res
    W = int(math.ceil((gx.max() - x0) / res)) + 1; H = int(math.ceil((gy.max() - y0) / res)) + 1
    g = np.zeros((H + 2, W + 2), bool)
    g[((gy - y0) / res).astype(int) + 1, ((gx - x0) / res).astype(int) + 1] = True
    # fill enclosed: flood from border
    from collections import deque
    seen = np.zeros_like(g); q = deque([(0, 0)]); seen[0, 0] = True
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < g.shape[0] and 0 <= nx < g.shape[1] and not seen[ny, nx] and not g[ny, nx]:
                seen[ny, nx] = True; q.append((ny, nx))
    filled = ~seen
    return {'res': res, 'x0': float(x0 - res), 'y0': float(y0 - res), 'w': g.shape[1], 'h': g.shape[0],
            'rows': [''.join('1' if v else '0' for v in row) for row in filled]}

for o in objs:
    if only and o.name not in only: continue
    for other in objs: other.hide_render = (other is not o)
    for rot in ROTS.get(o.name, [0]):
        key = f'{o.name}_r{rot}'
        o.rotation_euler = (0, 0, math.radians(rot))
        bpy.context.view_layer.update()
        me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        Vs = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', Vs); Vs = Vs.reshape(-1, 3)
        o.to_mesh_clear()
        Mw = np.array(o.matrix_world, np.float32); Vs = Vs @ Mw[:3, :3].T + Mw[:3, 3]
        rr = Vs @ np.array(R, np.float32); uu = Vs @ np.array(U, np.float32)
        pad = 0.25
        r0, r1 = rr.min() - pad, rr.max() + pad; u0, u1 = uu.min() - pad, uu.max() + pad
        resx = int(math.ceil((r1 - r0) * PPM)); resy = int(math.ceil((u1 - u0) * PPM))
        r1 = r0 + resx / PPM; u1 = u0 + resy / PPM
        sc.render.resolution_x = resx; sc.render.resolution_y = resy
        cd.ortho_scale = resx / PPM
        rc, uc = (r0 + r1) / 2, (u0 + u1) / 2
        cam.location = R * rc + U * uc - F * 200
        sc.render.filepath = os.path.join(OUT, key + '.png')
        bpy.ops.render.render(write_still=True)
        ax = float((0 - r0) * PPM); ay = float((u1 - 0) * PPM)
        occ = occupancy(o)
        bx = [float(Vs[:, 0].min()), float(-Vs[:, 1].max()), float(Vs[:, 0].max()), float(-Vs[:, 1].min())]
        meta[key] = {'obj': o.name, 'rot': rot, 'w2x': resx, 'h2x': resy, 'ax2x': ax, 'ay2x': ay, 'bbox_game': bx, 'height': float(Vs[:, 2].max()), 'occ': occ}
        json.dump(meta, open(mp, 'w'))
        print('DONE', key, resx, resy, flush=True)
    o.rotation_euler = (0, 0, 0)
