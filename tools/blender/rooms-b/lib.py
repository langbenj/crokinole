"""Modelling, baking and export helpers for the cottage, hall and cafe rooms.

Positions are given in BOARD space with heights above the floor: (x, h, z).
Blender space is (x, -z, h + FLOOR), so the glTF exporter's y-up turn lands back in board space.
"""
import bpy, bmesh, math, os, random, sys, time
import numpy as np
from mathutils import Vector, Matrix

FLOOR = -0.792
SRC = os.environ.get('CROK_SRC', '/tmp/crok-rooms-b/src')
TMP = os.environ.get('CROK_TMP', '/tmp/crok-rooms-b/work')
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
PUB = os.path.join(REPO, 'packages/client/public')
os.makedirs(TMP, exist_ok=True)
rnd = random.Random(7)
_mats = {}
_fit = {}


def V(x, h, z):
    return Vector((x, -z, h + FLOOR))


def reset(seed=7):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rnd.seed(seed); _mats.clear(); _fit.clear()
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w'); sc.world = w
    if not w.node_tree: w.use_nodes = True
    return sc


# ------------------------------------------------------------------ materials
def _img(path, data=False):
    im = bpy.data.images.load(path, check_existing=True)
    im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    return im


def _mul(nt, src, color, dst):
    mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
    nt.links.new(src, mx.inputs[6]); mx.inputs[7].default_value = (*color, 1); nt.links.new(mx.outputs[2], dst)


def mat(name, color=(1, 1, 1), rough=.6, metal=0., img=None, nrm=None, orm=None, emit=None, estr=0., alpha=None,
        nstr=1., fit=None, scale=1., double=False, trans=0., ior=1.5, coat=0.):
    """fit = a Poly Haven surface from the fitout pack. scale = metres covered by one texture tile."""
    if name in _mats: return _mats[name]
    if fit:
        before = set(bpy.data.objects); mb = set(bpy.data.materials)
        bpy.ops.import_scene.gltf(filepath=f'{SRC}/fit/{fit}.glb')
        m = next(x for x in bpy.data.materials if x not in mb)
        for o in set(bpy.data.objects) - before: bpy.data.objects.remove(o)
        nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); s = b.inputs['Base Color']
        if s.links and tuple(color) != (1, 1, 1): _mul(nt, s.links[0].from_socket, color, s)
        for n in nt.nodes:
            if n.type == 'NORMAL_MAP': n.inputs['Strength'].default_value = nstr
        m.name = name
    else:
        m = bpy.data.materials.new(name)
        if not m.node_tree: m.use_nodes = True
        nt = m.node_tree; b = nt.nodes['Principled BSDF']
        b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
        b.inputs['Base Color'].default_value = (*color, 1)

        def tex(p, data):
            t = nt.nodes.new('ShaderNodeTexImage'); t.image = _img(p, data); return t
        if img:
            t = tex(img, False)
            if tuple(color) != (1, 1, 1): _mul(nt, t.outputs[0], color, b.inputs['Base Color'])
            else: nt.links.new(t.outputs[0], b.inputs['Base Color'])
            if alpha: nt.links.new(t.outputs[1], b.inputs['Alpha'])
        elif alpha is not None: b.inputs['Alpha'].default_value = alpha
        if orm:
            t = tex(orm, True); sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(t.outputs[0], sp.inputs[0])
            nt.links.new(sp.outputs[1], b.inputs['Roughness'])
            if metal: nt.links.new(sp.outputs[2], b.inputs['Metallic'])
        if nrm:
            t = tex(nrm, True); n = nt.nodes.new('ShaderNodeNormalMap'); n.inputs['Strength'].default_value = nstr
            nt.links.new(t.outputs[0], n.inputs['Color']); nt.links.new(n.outputs[0], b.inputs['Normal'])
        if emit:
            b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = estr
        if trans: b.inputs['Transmission Weight'].default_value = trans; b.inputs['IOR'].default_value = ior
        if coat: b.inputs['Coat Weight'].default_value = coat
    m['tile'] = scale
    m.use_backface_culling = not double
    _mats[name] = m
    return m


def tinted(m, c):
    k = f'{m.name}|{c}'
    if k in _mats: return _mats[k]
    n = m.copy(); nt = n.node_tree; b = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'); s = b.inputs['Base Color']
    if s.links: _mul(nt, s.links[0].from_socket, c, s)
    else: s.default_value = (*c, 1)
    _mats[k] = n; return n


# ------------------------------------------------------------------ geometry
def link(o):
    bpy.context.scene.collection.objects.link(o); return o


def obj(name, bm, m, smooth=None, uv=True, lm=1.):
    """smooth = angle in degrees under which edges are shaded smooth."""
    me = bpy.data.meshes.new(name)
    if smooth is not None:
        for f in bm.faces: f.smooth = True
        a = math.radians(smooth)
        for e in bm.edges:
            if len(e.link_faces) == 2: e.smooth = e.calc_face_angle(0) < a
    bm.to_mesh(me); bm.free()
    o = link(bpy.data.objects.new(name, me))
    if m is not None: me.materials.append(m)
    if uv: box_uv(o, m['tile'] if m is not None else 1)
    o['lm'] = lm
    return o


def box_uv(o, tile, rot=False, jitter=True):
    """Metre box projection. Grain (u) runs along the longest side of each piece."""
    me = o.data
    uvl = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    n = len(me.loops)
    if not n: return
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    li = np.empty(n, int); me.loops.foreach_get('vertex_index', li)
    lt = np.array([p.loop_total for p in me.polygons]); fn = np.abs(np.array([p.normal[:] for p in me.polygons]))
    ax = np.repeat(fn.argmax(1), lt); p = co[li]; ext = np.ptp(co, axis=0); uv = np.zeros((n, 2))
    for a in range(3):
        k = ax == a; r = sorted((i for i in range(3) if i != a), key=lambda i: -ext[i])
        if rot: r = r[::-1]
        uv[k, 0] = p[k, r[0]]; uv[k, 1] = p[k, r[1]]
    uv /= tile
    if jitter: uv += [rnd.random(), rnd.random()]
    uvl.data.foreach_set('uv', uv.ravel())


def box(name, x, h, z, w, hh, d, m, bevel=.004, seg=2, rot=(0, 0, 0), lm=1., uvrot=False, jitter=True):
    """Centre at (x, h, z); w along x, hh up, d along z. rot in degrees about blender x, y, z."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * w, v.co.y * d, v.co.z * hh))
    b = min(bevel, min(w, hh, d) * .45)
    if b > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, affect='EDGES', profile=.5, clamp_overlap=True)
    o = obj(name, bm, m, smooth=40, lm=lm)
    if uvrot or not jitter: box_uv(o, m['tile'], uvrot, jitter)
    o.location = V(x, h, z); o.rotation_euler = [math.radians(a) for a in rot]
    return o


def beam(name, a, b, w, d, m, bevel=.004, lm=1., roll=0):
    """Square bar from board-space point a to b; w sideways, d deep."""
    A, B = V(*a), V(*b); L = (B - A).length
    o = box(name, 0, 0, 0, w, L, d, m, bevel, lm=lm); o.location = (A + B) / 2
    q = (B - A).to_track_quat('Z', 'Y'); o.rotation_euler = (q @ Matrix.Rotation(roll, 3, 'Z').to_quaternion()).to_euler(); return o


def lathe(name, x, h, z, prof, m, seg=24, cap=True, lm=1., rot=(0, 0, 0), smooth=50):
    """prof = [(radius, height), ...] from bottom to top."""
    bm = bmesh.new(); rings = []
    for r, y in prof:
        rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), y)) for i in range(seg)] if r > 1e-5 else [bm.verts.new((0, 0, y))])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg; q = list(dict.fromkeys([a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]))
            if len(q) > 2 and not bm.faces.get(q): bm.faces.new(q)
    if cap:
        if len(rings[0]) > 1: bm.faces.new(rings[0][::-1])
        if len(rings[-1]) > 1: bm.faces.new(rings[-1])
    o = obj(name, bm, m, smooth=smooth, lm=lm)
    uvl = o.data.uv_layers['UVMap']; R = max(p[0] for p in prof); t = m['tile']
    for f in o.data.polygons:
        if abs(f.normal.z) > .9: continue
        a0 = None
        for li in f.loop_indices:
            c = o.data.vertices[o.data.loops[li].vertex_index].co; a = math.atan2(c.y, c.x)
            if a0 is None: a0 = a
            while a - a0 > math.pi: a -= 2 * math.pi
            while a - a0 < -math.pi: a += 2 * math.pi
            uvl.data[li].uv = (c.z / t, a * R / t)
    o.location = V(x, h, z); o.rotation_euler = [math.radians(a) for a in rot]
    return o


def cyl(name, x, h, z, r, hh, m, seg=20, bevel=.003, **k):
    b = min(bevel, r * .4, hh * .4)
    return lathe(name, x, h, z, [(r - b, 0), (r, b), (r, hh - b), (r - b, hh)], m, seg, **k)


def tube(name, pts, r, m, seg=8, lm=1., closed=False, caps=True):
    """Round bar through board-space points [(x, h, z), ...]; r may be a list."""
    P = [V(*p) for p in pts]; n = len(P); rs = r if isinstance(r, (list, tuple)) else [r] * n
    bm = bmesh.new(); rings = []; up = None
    for i, p in enumerate(P):
        a = P[(i - 1) % n] if (i or closed) else p; b = P[(i + 1) % n] if (i < n - 1 or closed) else p
        t = (b - a).normalized()
        if up is None: up = t.orthogonal().normalized()
        up = (up - t * up.dot(t)).normalized(); s = t.cross(up)
        rings.append([bm.verts.new(p + rs[i] * (math.cos(2 * math.pi * k / seg) * up + math.sin(2 * math.pi * k / seg) * s)) for k in range(seg)])
    for i in range(n if closed else n - 1):
        a, b = rings[i], rings[(i + 1) % n]
        for k in range(seg):
            j = (k + 1) % seg; bm.faces.new((a[k], a[j], b[j], b[k]))
    if caps and not closed: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj(name, bm, m, smooth=60, lm=lm)


def bent(pts, k=.04, n=4):
    """Rounds the corners of a polyline."""
    P = [Vector(p) for p in pts]; out = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):
        s = b + (a - b).normalized() * min(k, (a - b).length * .45); e = b + (c - b).normalized() * min(k, (c - b).length * .45)
        for i in range(n + 1):
            t = i / n; out.append(s * (1 - t) ** 2 + b * 2 * t * (1 - t) + e * t * t)
    return out + [P[-1]]


def quad(name, corners, m, uv=((0, 0), (1, 0), (1, 1), (0, 1)), nx=1, ny=1, lm=1., fn=None):
    """Four board-space corners, counter-clockwise from the visible side. fn(u, v, p) may move points."""
    A, B, C, D = [V(*c) for c in corners]; bm = bmesh.new(); g = []
    for j in range(ny + 1):
        r = []
        for i in range(nx + 1):
            u, v = i / nx, j / ny; p = (A * (1 - u) + B * u) * (1 - v) + (D * (1 - u) + C * u) * v
            r.append(bm.verts.new(fn(u, v, p) if fn else p))
        g.append(r)
    ul = bm.loops.layers.uv.new('UVMap')
    for j in range(ny):
        for i in range(nx):
            f = bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i])); f.smooth = nx * ny > 1
            for l, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                a /= nx; b /= ny
                l[ul].uv = [(uv[0][k] * (1 - a) + uv[1][k] * a) * (1 - b) + (uv[3][k] * (1 - a) + uv[2][k] * a) * b for k in (0, 1)]
    return obj(name, bm, m, uv=False, lm=lm)


def fit(asset, x, h, z, ry=0, s=1., lm=1., name=None, tint=None, dec=None, lite=False):
    """Places a Poly Haven model from the fitout pack. ry = degrees about up. dec = keep this share of triangles."""
    key = (asset, dec, lite)
    if key not in _fit:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=f'{SRC}/fit/{asset}{"-lite" if lite else ""}.glb')
        new = [o for o in bpy.data.objects if o not in before]; bpy.context.view_layer.update()
        ms = [o for o in new if o.type == 'MESH']; bm = bmesh.new(); mats = []
        for o in ms:
            me = o.data.copy(); me.transform(o.matrix_world)
            if o.matrix_world.determinant() < 0: me.flip_normals()
            idx = []
            for mm in me.materials:
                if mm not in mats: mats.append(mm)
                idx.append(mats.index(mm))
            for p in me.polygons: p.material_index = idx[p.material_index] if idx else 0
            if me.uv_layers: me.uv_layers[0].name = 'UVMap'
            bm.from_mesh(me)
        for o in new: bpy.data.objects.remove(o)
        me = bpy.data.meshes.new(asset); bm.to_mesh(me); bm.free()
        for mm in mats: me.materials.append(mm); mm['tile'] = 1
        if dec:
            o = link(bpy.data.objects.new('t', me)); o.modifiers.new('d', 'DECIMATE').ratio = dec
            dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
        _fit[key] = me
    me = _fit[key].copy()
    if tint:
        for i, mm in enumerate(me.materials): me.materials[i] = tinted(mm, tint)
    o = link(bpy.data.objects.new(name or asset, me)); o.location = V(x, h, z); o.rotation_euler.z = math.radians(ry)
    o.scale = s if isinstance(s, tuple) else (s, s, s); o['lm'] = lm
    return o


def dup(o):
    n = o.copy(); n.data = o.data.copy(); return link(n)


def group(objs, x=0, h=0, z=0, ry=0):
    """Moves pieces that were modelled around the origin (on the floor) to a place in the room."""
    M = Matrix.Translation(Vector((x, -z, h))) @ Matrix.Rotation(math.radians(ry), 4, 'Z')
    bpy.context.view_layer.update()
    for o in objs: o.matrix_world = M @ o.matrix_world
    return objs


def dupgroup(objs, x=0, h=0, z=0, ry=0):
    n = [dup(o) for o in objs]; bpy.context.view_layer.update(); return group(n, x, h, z, ry)


class Made:
    """with Made() as t: ...   t.objs = everything made inside."""
    def __enter__(self): self.b = set(bpy.data.objects); self.objs = []; return self
    def __exit__(self, *a): self.objs = [o for o in bpy.data.objects if o not in self.b]


# ------------------------------------------------------------------ join, unwrap, bake, export
def select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def join(objs, name):
    """One mesh from many, materials kept. Keeps a per-face lightmap weight in attribute 'lmw'."""
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    mats = []; bm = bmesh.new(); w = bm.faces.layers.float.new('lmw'); nr = bm.faces.layers.float.new('near')
    for o in objs:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0: me.flip_normals()
        idx = []
        for mm in me.materials:
            if mm not in mats: mats.append(mm)
            idx.append(mats.index(mm))
        for p in me.polygons: p.material_index = (idx or [0])[p.material_index]
        for l in [l.name for l in me.uv_layers][1:]: me.uv_layers.remove(me.uv_layers[l])
        if me.uv_layers: me.uv_layers[0].name = 'UVMap'
        for a in [a.name for a in me.color_attributes]: me.color_attributes.remove(me.color_attributes[a])
        n = len(bm.faces); bm.from_mesh(me); bm.faces.ensure_lookup_table(); k = float(o.get('lm', 1)); q = float(o.get('near', 0))
        for f in bm.faces[n:]: f[w] = k; f[nr] = q
        bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for mm in mats: me.materials.append(mm)
    for o in objs: bpy.data.objects.remove(o)
    return link(bpy.data.objects.new(name, me))


def tris(o):
    return sum(p.loop_total - 2 for p in o.data.polygons)


def unwrap(o, res, margin_px=2.5):
    """Second UV set 'LM': smart projection, island size follows area x weight, then packed."""
    t = time.time(); me = o.data; me.uv_layers.active = me.uv_layers.new(name='LM')
    select([o]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    n = len(me.loops); uv = np.empty(n * 2, np.float32); me.uv_layers['LM'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    fw = np.empty(len(me.polygons), np.float32); me.attributes['lmw'].data.foreach_get('value', fw)
    uv *= np.repeat(fw, [p.loop_total for p in me.polygons])[:, None]  # islands never mix weights; packing fixes the overlaps
    me.uv_layers['LM'].data.foreach_set('uv', uv.ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(shape_method='AABB', rotate=True, rotate_method='CARDINAL', scale=True, margin_method='FRACTION', margin=margin_px / res)
    bpy.ops.object.mode_set(mode='OBJECT'); me.uv_layers['UVMap'].active_render = True
    print(f'unwrap {o.name}: {tris(o)} tris, {time.time() - t:.0f}s', flush=True)


def split_near(o):
    """After unwrapping: (far, near) objects that share the lightmap atlas. Near = lit live by the key lamp."""
    out = []
    o.name = 'joined'
    for name, keep in (('room', 0), ('near', 1)):
        n = o.copy(); n.data = o.data.copy(); n.name = name; link(n); bm = bmesh.new(); bm.from_mesh(n.data); l = bm.faces.layers.float['near']
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if round(f[l]) != keep], context='FACES')
        used = sorted({f.material_index for f in bm.faces}); mp = {a: i for i, a in enumerate(used)}
        for f in bm.faces: f.material_index = mp[f.material_index]
        idx = [f.material_index for f in bm.faces]; bm.to_mesh(n.data); bm.free(); ms = [o.data.materials[a] for a in used]; n.data.materials.clear()
        for m in ms: n.data.materials.append(m)
        n.data.polygons.foreach_set('material_index', idx)  # clear() had reset them
        out.append(n)
    bpy.data.objects.remove(o); return out


def cycles(spp, bounces=5):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles
    c.device = 'CPU'; c.samples = spp; c.use_adaptive_sampling = False; c.max_bounces = bounces; c.diffuse_bounces = bounces
    c.transparent_max_bounces = 12; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 6; c.use_denoising = True
    sc.view_settings.view_transform = 'Standard'
    return sc


def bake(o, res, spp, key=None, passes=1, direct_key=False):
    """Irradiance / PI for white: everything except the DIRECT light of `key` (unless direct_key). Returns (res, res, 3) floats, v upward."""
    sc = cycles(spp); t = time.time()
    im = bpy.data.images.new('bake', res, res, float_buffer=True, alpha=True); im.colorspace_settings.name = 'Linear Rec.709'
    for m in o.data.materials:
        nt = m.node_tree; nd = nt.nodes.new('ShaderNodeTexImage'); nd.image = im; nd.name = 'BAKE'; nt.nodes.active = nd
        uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'LM'; uvn.name = 'BAKEUV'; nt.links.new(uvn.outputs[0], nd.inputs[0])
    o.data.uv_layers.active = o.data.uv_layers['LM']; o.data.uv_layers['UVMap'].active_render = True
    select([o]); b = sc.render.bake; b.use_pass_color = False; b.margin = 2; b.use_clear = True; b.margin_type = 'ADJACENT_FACES'

    def go(direct, indirect):
        b.use_pass_direct = direct; b.use_pass_indirect = indirect; s = 0
        for i in range(passes):  # short passes: the machine is shared
            sc.cycles.seed = i * 17 + 3; t1 = time.time(); bpy.ops.object.bake(type='DIFFUSE')
            a = np.empty(res * res * 4, np.float32); im.pixels.foreach_get(a); s = s + a.reshape(res, res, 4)[..., :3]; print(f'  pass {i} {time.time() - t1:.0f}s', flush=True)
        return s / passes
    if key: key.hide_render = not direct_key
    out = go(True, True)
    if key and not direct_key:
        key.hide_render = False
        lamps = [l for l in bpy.data.objects if l.type == 'LIGHT' and l is not key and not l.hide_render]
        for l in lamps: l.hide_render = True
        s = [n.inputs[1] for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND']
        s += [n.inputs['Emission Strength'] for m in bpy.data.materials if m.node_tree for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED']
        old = [x.default_value for x in s]
        for x in s: x.default_value = 0
        out = out + go(False, True)
        for x, v in zip(s, old): x.default_value = v
        for l in lamps: l.hide_render = False
    for m in o.data.materials:
        for k in ('BAKE', 'BAKEUV'): m.node_tree.nodes.remove(m.node_tree.nodes[k])
    bpy.data.images.remove(im); print(f'bake {o.name} {res}px {spp}spp {time.time() - t:.0f}s', flush=True)
    return out


def denoise(a):
    """Open Image Denoise through a one-node compositor render."""
    h, w, _ = a.shape; sc = bpy.data.scenes.new('dn')
    im = bpy.data.images.new('dn', w, h, float_buffer=True); im.colorspace_settings.name = 'Linear Rec.709'
    im.pixels.foreach_set(np.concatenate([a, np.ones((h, w, 1), np.float32)], 2).astype(np.float32).ravel())
    im.filepath_raw = f'{TMP}/dn_in.exr'; im.file_format = 'OPEN_EXR'; im.save()
    nt = bpy.data.node_groups.new('dn', 'CompositorNodeTree'); sc.compositing_node_group = nt
    nt.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    i = nt.nodes.new('CompositorNodeImage'); i.image = im; d = nt.nodes.new('CompositorNodeDenoise'); g = nt.nodes.new('NodeGroupOutput')
    nt.links.new(i.outputs[0], d.inputs[0]); nt.links.new(d.outputs[0], g.inputs[0])
    sc.render.resolution_x = w; sc.render.resolution_y = h; sc.render.resolution_percentage = 100; sc.render.engine = 'CYCLES'; sc.cycles.samples = 1; sc.cycles.device = 'CPU'
    co = bpy.data.objects.new('dn', bpy.data.cameras.new('dn')); sc.collection.objects.link(co); sc.camera = co
    r = render_exr(sc, f'{TMP}/dn.exr', w, h)[::-1]
    bpy.data.images.remove(im); bpy.data.scenes.remove(sc); bpy.data.node_groups.remove(nt); bpy.data.objects.remove(co)
    return r


def render_exr(sc, f, w, h):
    """Linear pixels, top row first."""
    sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'; sc.render.filepath = f
    bpy.ops.render.render(write_still=True, scene=sc.name)
    r = bpy.data.images.load(f); r.colorspace_settings.name = 'Linear Rec.709'; b = np.empty(w * h * 4, np.float32); r.pixels.foreach_get(b); bpy.data.images.remove(r)
    return b.reshape(h, w, 4)[::-1, :, :3].copy()


def to_srgb(x):
    x = np.clip(x, 0, 1); return np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)


def save_lightmap(a, path, mx=None, low=None):
    """Bottom-up in, top-down out: fits the exporter's flipped v with flipY = false. Returns the scale to give kit.lightmap."""
    from PIL import Image
    mx = mx or float(np.percentile(a.max(2), 99.7)) * 1.05
    n = to_srgb(a[::-1] / mx) * 255 + np.random.default_rng(1).random(a.shape) - .5
    im = Image.fromarray(np.clip(n + .5, 0, 255).astype(np.uint8)); os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, quality=92, method=6)
    if low: im.resize((im.width // 2,) * 2, Image.LANCZOS).save(low, quality=88, method=6)
    print('lightmap', path, 'max', round(mx, 4), os.path.getsize(path) // 1024, 'KB', flush=True)
    return round(mx, 4)


def pano(x, h, z, w, path=None, spp=32):
    """Equirect capture from a board-space point, laid out as three samples it: centre = +x, u grows toward +z."""
    sc = cycles(spp); c = bpy.data.cameras.new('p'); co = link(bpy.data.objects.new('p', c)); c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'
    co.location = V(x, h, z); co.rotation_euler = (math.pi / 2, 0, -math.pi / 2); c.clip_start = .01
    old = sc.camera; sc.camera = co; hh = w // 2; sc.render.resolution_x = w; sc.render.resolution_y = hh; sc.render.resolution_percentage = 100
    t = time.time(); b = render_exr(sc, f'{TMP}/pano.exr', w, hh); bpy.data.objects.remove(co); sc.camera = old
    print(f'pano {w}x{hh} {time.time() - t:.0f}s', flush=True)
    if path: save_hdr(b, path)
    return b


def save_hdr(a, path):
    """Flat Radiance RGBE writer."""
    os.makedirs(os.path.dirname(path), exist_ok=True); h, w, _ = a.shape; m = np.maximum(a.max(2), 1e-9)
    e = np.ceil(np.log2(m)); f = 256 / 2 ** e; out = np.zeros((h, w, 4), np.uint8)
    out[..., :3] = np.clip(a * f[..., None], 0, 255); out[..., 3] = np.where(m < 1e-8, 0, e + 128); out[m < 1e-8] = 0
    with open(path, 'wb') as fp: fp.write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n' % (h, w)); fp.write(out.tobytes())


def ambient_cube(x, h, z, spp=48):
    """Six irradiance/PI colours (+x -x +y -y +z -z, board space) at a point: what the kit's ambient() wants."""
    b = pano(x, h, z, 64, spp=spp); hh, w, _ = b.shape
    th = (np.arange(hh) + .5) / hh * np.pi; ph = ((np.arange(w) + .5) / w - .5) * 2 * np.pi
    y = np.cos(th)[:, None] * np.ones(w); X = np.sin(th)[:, None] * np.cos(ph); Z = np.sin(th)[:, None] * np.sin(ph)
    dw = np.sin(th)[:, None] * (np.pi / hh) * (2 * np.pi / w); out = []
    for a, s in ((X, 1), (X, -1), (y, 1), (y, -1), (Z, 1), (Z, -1)):
        k = np.clip(a * s, 0, None) * dw; out.append([round(float((b[..., c] * k).sum() / np.pi), 4) for c in range(3)])
    return out


def export(objs, path, decimate=None, anim=False, **kw):
    """decimate = {object name: ratio}."""
    mods = []
    for o in objs:
        if decimate and o.name in decimate: m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = decimate[o.name]; mods.append((o, m))
    select(objs); os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=not anim, export_animations=anim, export_yup=True, **kw)
    for o, m in mods: o.modifiers.remove(m)
    print('export', path, os.path.getsize(path) // 1024, 'KB', flush=True)


# ------------------------------------------------------------------ lights and quick looks
def _aim(o, d):
    o.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler(); return o


def area(name, x, h, z, w, d, power, color=(1, 1, 1), look=(0, -1, 0)):
    l = bpy.data.lights.new(name, 'AREA'); l.shape = 'RECTANGLE'; l.size = w; l.size_y = d; l.energy = power; l.color = color
    o = link(bpy.data.objects.new(name, l)); o.location = V(x, h, z); return _aim(o, (look[0], -look[2], look[1]))


def point(name, x, h, z, power, color=(1, .75, .5), r=.04):
    l = bpy.data.lights.new(name, 'POINT'); l.energy = power; l.color = color; l.shadow_soft_size = r
    o = link(bpy.data.objects.new(name, l)); o.location = V(x, h, z); return o


def spot(name, x, h, z, candela, color, target=(0, .74, 0), angle=.95, r=.05, blend=.6):
    """Matches kit.keyLight: candela = three intensity, angle = half cone in radians."""
    l = bpy.data.lights.new(name, 'SPOT'); l.energy = candela * 4 * math.pi; l.color = color; l.spot_size = angle * 2; l.spot_blend = blend; l.shadow_soft_size = r
    o = link(bpy.data.objects.new(name, l)); o.location = V(x, h, z); return _aim(o, V(*target) - V(x, h, z))


def sun(name, frm, strength, color, size=1.):
    """frm = board-space direction the light comes from."""
    l = bpy.data.lights.new(name, 'SUN'); l.energy = strength; l.color = color; l.angle = math.radians(size)
    return _aim(link(bpy.data.objects.new(name, l)), (-frm[0], frm[2], -frm[1]))


def view(path, seat=0, dx=0, w=960, hh=540, spp=24, fov=50, eye=None, look=None):
    """A quick Cycles look from the seated eye."""
    sc = cycles(spp, 4); c = bpy.data.cameras.new('v'); co = link(bpy.data.objects.new('v', c)); s = 1 if seat == 0 else -1
    e = V(*(eye or (dx * s, .46 - FLOOR, .66 * s))); t = V(*(look or (dx * s * .5, .46 - FLOOR - .15, -1 * s)))
    co.location = e; _aim(co, t - e); c.sensor_fit = 'VERTICAL'; c.angle = math.radians(fov); c.clip_start = .02
    sc.camera = co; sc.render.resolution_x = w; sc.render.resolution_y = hh; sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_depth = '8'; sc.render.filepath = path; sc.view_settings.view_transform = 'AgX'
    t = time.time(); bpy.ops.render.render(write_still=True); bpy.data.objects.remove(co); print(f'view {path} {time.time() - t:.0f}s', flush=True)


# ------------------------------------------------------------------ painted textures
def fbm(w, h, base=4, octs=6, seed=0, gain=.5, ax=1, ay=1):
    """Tileable value noise 0..1. ax/ay stretch the cells."""
    r = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); amp = 1
    for o in range(octs):
        nx = max(1, int(base * ax * 2 ** o)); ny = max(1, int(base * ay * 2 ** o))
        if nx > w or ny > h: break
        g = r.random((ny, nx), np.float32); X = np.arange(w) * nx / w; Y = np.arange(h) * ny / h
        x0 = X.astype(int); y0 = Y.astype(int); fx = X - x0; fy = Y - y0; fx = fx * fx * (3 - 2 * fx); fy = (fy * fy * (3 - 2 * fy))[:, None]
        x1 = (x0 + 1) % nx; y1 = (y0 + 1) % ny
        a = g[y0][:, x0] * (1 - fx) + g[y0][:, x1] * fx; b = g[y1][:, x0] * (1 - fx) + g[y1][:, x1] * fx
        out += amp * (a * (1 - fy) + b * fy); amp *= gain
    return (out - out.min()) / (np.ptp(out) + 1e-9)


def save_tex(name, a, q=90):
    from PIL import Image
    p = f'{TMP}/{name}'; im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    im.save(p, quality=q) if p.endswith('jpg') else im.save(p); return p


def normal_from(hm, strength=2.):
    """Height map to tileable tangent normal map."""
    dx = (np.roll(hm, -1, 1) - np.roll(hm, 1, 1)) * strength; dy = (np.roll(hm, -1, 0) - np.roll(hm, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(hm)], 2); n /= np.linalg.norm(n, axis=2, keepdims=True); return n * .5 + .5


def orm_map(rough, metal=0.):
    r = np.asarray(rough, np.float32); return np.stack([np.ones_like(r), r, np.ones_like(r) * metal], 2)
