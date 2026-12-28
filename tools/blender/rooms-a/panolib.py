"""Room scenery the cheap photoreal way.

A room half is modelled in Blender with full Cycles materials, rendered path-traced from the seated eye as a
few depth layers (each layer still lights and shadows the others), and projected back onto its own geometry in
the browser. Objects hidden behind a nearer layer are therefore still painted when the head leans.

Board space throughout (metres, y up, playing surface y=0): P(x, y, z) converts to Blender's z-up.
"""
import bpy, bmesh, math, os, sys, json, struct, time, random
import numpy as np
from mathutils import Vector, Matrix, noise

FLOOR = -0.792; EYE = (0, .46, .66)
FIT = os.environ.get('CROK_FIT', '/tmp/crok-rooms-a/fit')
TEX = os.environ.get('CROK_TEX', '/home/claude/concepts/tex')
P = lambda x, y, z: Vector((x, -z, y))

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'
    s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)
    s.view_settings.view_transform = 'Raw'
    return s

# ------------------------------------------------------------------ materials
class M:
    """Tiny node helper round a Principled shader."""
    def __init__(s, name, **k):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.n = s.t.nodes; s.l = s.t.links
        s.b = s.n['Principled BSDF']; s.set(**k)
    def set(s, **k):
        names = dict(color='Base Color', rough='Roughness', metal='Metallic', trans='Transmission Weight', ior='IOR', alpha='Alpha', coat='Coat Weight', coat_rough='Coat Roughness', emit='Emission Color', glow='Emission Strength', sheen='Sheen Weight', sss='Subsurface Weight', spec='Specular IOR Level')
        for a, v in k.items():
            i = s.b.inputs[names[a]]
            if hasattr(v, 'links') or isinstance(v, bpy.types.NodeSocket): s.l.new(v, i)
            else: i.default_value = (*v, 1) if a in ('color', 'emit') and len(v) == 3 else v
        return s
    def node(s, ty, inp=None, **k):
        n = s.n.new('ShaderNode' + ty)
        for a, v in k.items(): setattr(n, a, v)
        for a, v in (inp or {}).items():
            if isinstance(v, bpy.types.NodeSocket): s.l.new(v, n.inputs[a])
            else: n.inputs[a].default_value = v
        return n
    def pos(s, scale=1.0, rot=(0, 0, 0), jitter=True):
        """object-space metres, each object shifted so repeats never line up"""
        c = s.node('TexCoord').outputs['Object']; mp = s.node('Mapping', {'Vector': c, 'Rotation': rot, 'Scale': (scale,) * 3 if not hasattr(scale, '__len__') else scale})
        if not jitter: return mp.outputs[0]
        r = s.node('ObjectInfo').outputs['Random']; sh = s.node('VectorMath', {0: mp.outputs[0]}, operation='ADD')
        k = s.node('CombineXYZ', {'X': s.math('MULTIPLY', r, 7.13), 'Y': s.math('MULTIPLY', r, 3.77), 'Z': s.math('MULTIPLY', r, 5.31)})
        s.l.new(k.outputs[0], sh.inputs[1]); return sh.outputs[0]
    def math(s, op, a, b=0.0, c=0.0):
        n = s.n.new('ShaderNodeMath'); n.operation = op
        for i, v in enumerate((a, b, c)):
            if isinstance(v, bpy.types.NodeSocket): s.l.new(v, n.inputs[i])
            else: n.inputs[i].default_value = v
        return n.outputs[0]
    def noise(s, scale, detail=4, rough=.55, vec=None, stretch=None):
        v = vec or s.pos()
        if stretch: v = s.node('Mapping', {'Vector': v, 'Scale': stretch}).outputs[0]
        return s.node('TexNoise', {'Vector': v, 'Scale': scale, 'Detail': detail, 'Roughness': rough}).outputs[0]
    def ramp(s, f, *stops):
        n = s.node('ValToRGB', {'Fac': f}); e = n.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for el, (p, c) in zip(e, stops): el.position = p; el.color = (*c, 1) if hasattr(c, '__len__') else (c, c, c, 1)
        return n.outputs[0]
    def mix(s, f, a, b, mode='MIX'):
        n = s.n.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = mode; n.clamp_factor = True
        for i, v in ((0, f), (6, a), (7, b)):
            if isinstance(v, bpy.types.NodeSocket): s.l.new(v, n.inputs[i])
            else: n.inputs[i].default_value = v if i == 0 else ((*v, 1) if len(v) == 3 else v)
        return n.outputs[2]
    def img(s, path, size=1.0, rot=(0, 0, 0), data=False, box=True, vec=None, jitter=True, clip=False):
        """size = metres covered by one tile"""
        im = bpy.data.images.load(path, check_existing=True)
        if data: im.colorspace_settings.name = 'Non-Color'
        n = s.node('TexImage', {'Vector': vec or s.pos(1 / size, rot, jitter)}); n.image = im
        if clip: n.extension = 'CLIP'
        if box: n.projection = 'BOX'; n.projection_blend = .15
        return n
    def bump(s, h, strength=.3, dist=.002):
        b = s.node('Bump', {'Height': h, 'Strength': strength, 'Distance': dist}); s.l.new(b.outputs[0], s.b.inputs['Normal']); return s

def pbr(name, src, size, rot=(0, 0, 0), tint=None, gain=1.0, rough=None, bump=.5, dist=.004, coat=0, sat=1.0, jitter=True):
    """A Poly Haven finish from the CC0 fitout-assets package, box projected at a real size."""
    import glob
    f = {k: glob.glob(f'{FIT}/{src}.*.{k}.webp') for k in ('col', 'ormao', 'nor')}
    m = M(name); c = m.img(f['col'][0], size, rot, jitter=jitter).outputs[0]
    if sat != 1 or gain != 1: c = m.node('HueSaturation', {'Color': c, 'Saturation': sat, 'Value': gain}).outputs[0]
    if tint: c = m.mix(1, c, tint, 'MULTIPLY')
    m.col = c; m.set(color=c, coat=coat, coat_rough=.2)
    o = m.img(f['ormao'][0], size, rot, data=True, jitter=jitter).outputs[0]
    g = m.node('SeparateColor', {'Color': o}).outputs[1]
    if rough: g = m.math('MULTIPLY_ADD', g, rough[1] - rough[0], rough[0])
    m.rough = g; m.set(rough=g)
    h = m.node('RGBToBW', {'Color': m.img(f['col'][0], size, rot, jitter=jitter).outputs[0]}).outputs[0]
    m.bump(h, bump, dist); return m

def wood(name, dark, light, axis='y', rough=(.32, .55), coat=.25, scale=1.0, wear=None, src=None):
    """Stained timber: grain runs along board axis x, y (up) or z. wear = colour shown on worn edges."""
    m = M(name); v = m.pos()
    st = {'x': (.06, 1, 1), 'y': (1, 1, .06), 'z': (1, .06, 1)}[axis]
    fig = m.noise(9 * scale, 5, .6, v, st); fine = m.noise(130 * scale, 3, .65, v, st); big = m.noise(1.6, 2, .5, v)
    pore = m.noise(420 * scale, 2, .5, v, tuple(.35 * a if a < 1 else 1 for a in st))
    f = m.math('ADD', m.math('MULTIPLY', fig, .62), m.math('MULTIPLY', fine, .38))
    c = m.ramp(f, (.36, dark), (.52, tuple((a + b) / 2 for a, b in zip(dark, light))), (.66, light))
    c = m.mix(m.math('MULTIPLY', big, .55), c, tuple(a * .45 for a in dark))
    c = m.mix(m.ramp(pore, (.36, .55), (.44, 0.)), c, tuple(a * .25 for a in dark))
    if wear:
        g = m.node('NewGeometry').outputs['Pointiness']; e = m.ramp(g, (.505, 0.), (.54, 1.)); k = m.noise(22, 4, .7, v)
        c = m.mix(m.math('MULTIPLY', e, m.ramp(k, (.42, 0.), (.6, .85))), c, wear)
    m.col = c
    m.set(color=c, rough=m.math('MULTIPLY_ADD', m.noise(6, 4, .6, v), rough[1] - rough[0], rough[0]), coat=coat, coat_rough=.18)
    return m.bump(m.math('ADD', fine, pore), .18, .0012)

def plain(name, color, rough=.5, metal=0, grime=.25, **k):
    m = M(name, metal=metal, **k); v = m.pos(); n = m.noise(7, 5, .65, v)
    m.set(color=m.mix(m.math('MULTIPLY', m.ramp(n, (.4, 0.), (.75, 1.)), grime), color, tuple(c * .35 for c in color)),
          rough=m.math('MULTIPLY_ADD', m.noise(16, 5, .6, v), rough * .5, rough * .75))
    return m
def glass(name, color=(1, 1, 1), rough=.02, ior=1.45): return M(name, color=color, trans=1, rough=rough, ior=ior)
def glow(name, color, strength):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; n.clear()
    e = n.new('ShaderNodeEmission'); e.inputs[0].default_value = (*color, 1); e.inputs[1].default_value = strength
    o = n.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(e.outputs[0], o.inputs[0]); w = type('G', (), {})(); w.m = m; return w
def picture(name, path, rough=.35, gain=1.0, emit=0):
    """image over the object's generated 0..1 box (x right, z up)"""
    m = M(name, rough=rough); g = m.node('TexCoord').outputs['UV']; im = m.img(path, box=False, vec=g).outputs[0]
    if gain != 1: im = m.mix(1, im, (gain,) * 3, 'MULTIPLY')
    if emit: m.set(color=(0, 0, 0), emit=im, glow=emit)
    else: m.set(color=im)
    return m

# ------------------------------------------------------------------ geometry
LAYER = {}
class Scene:
    """Collects objects. layer = which render/projection layer, solid = goes into the browser mesh."""
    layer = 'shell'
def _add(me, mat, name, layer=None):
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if mat is not None: me.materials.append(getattr(mat, 'm', mat))
    o['layer'] = layer or Scene.layer; return o
def _finish(bm, mat, name, smooth=False, bevel=0, seg=2, layer=None, sub=0):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = _add(me, mat, name, layer)
    if smooth: me.shade_smooth()
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.harden_normals = False
    if sub: q = o.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = sub
    return o

def box(size, at, mat, bevel=.003, rot=None, name='box', layer=None, seg=2):
    """size (x, y, z) in board axes, at = centre."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(size[0], size[2], size[1]), verts=bm.verts)
    o = _finish(bm, mat, name, bevel=min(bevel, min(size) * .4), seg=seg, layer=layer); o.location = P(*at)
    if rot: o.rotation_euler = (rot[0], -rot[2], rot[1])
    return o
def span(x0, x1, y0, y1, z0, z1, mat, bevel=.003, **k):
    return box((abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), mat, bevel, **k)
def lathe(prof, at, mat, seg=28, name='lathe', layer=None, rot=None, smooth=True, scale=1):
    """prof: list of (radius, height). Open ends on the axis close themselves."""
    bm = bmesh.new(); vs = [bm.verts.new((r * scale, 0, h * scale)) for r, h in prof]; es = [bm.edges.new(p) for p in zip(vs, vs[1:])]
    bmesh.ops.spin(bm, geom=vs + es, angle=math.tau, steps=seg, axis=(0, 0, 1), cent=(0, 0, 0)); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = _finish(bm, mat, name, layer=layer)
    if smooth: o.data.shade_smooth(); o.data.set_sharp_from_angle(angle=.6)
    o.location = P(*at)
    if rot: o.rotation_euler = (rot[0], -rot[2], rot[1])
    return o
def tube(pts, r, mat, name='tube', layer=None, cyclic=False, res=3, smooth=True):
    """round bar through board-space points"""
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = res; c.use_fill_caps = True; c.resolution_u = 6
    s = c.splines.new('NURBS' if smooth and len(pts) > 2 else 'POLY'); s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts): p.co = (*P(*q), 1)
    if smooth and len(pts) > 2: s.order_u = 3; s.use_endpoint_u = not cyclic
    s.use_cyclic_u = cyclic; o = bpy.data.objects.new(name, c); bpy.context.scene.collection.objects.link(o); c.materials.append(getattr(mat, 'm', mat)); o['layer'] = layer or Scene.layer
    for sp in c.splines: sp.use_smooth = True
    return o
def quad(corners, mat, name='quad', layer=None, cuts=0):
    """corners in board space: bottom-left, bottom-right, top-right, top-left as seen by the viewer. Has UVs."""
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new(P(*c)) for c in corners]); uv = bm.loops.layers.uv.new('UVMap')
    for l, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[uv].uv = t
    if cuts: bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=cuts, use_grid_fill=True)
    return _finish(bm, mat, name, layer=layer)
def extrude(poly, depth, at, mat, axis='z', bevel=.002, name='ext', layer=None, smooth=False):
    """2D outline (u, v) pushed along a board axis. axis z: u=x v=y. axis x: u=z v=y. axis y: u=x v=z."""
    f = {'z': lambda u, v, d: P(u, v, d), 'x': lambda u, v, d: P(d, v, u), 'y': lambda u, v, d: P(u, d, v)}[axis]
    bm = bmesh.new(); a = [bm.verts.new(f(u, v, -depth / 2)) for u, v in poly]; b = [bm.verts.new(f(u, v, depth / 2)) for u, v in poly]
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(len(a)): bm.faces.new((a[i - 1], a[i], b[i], b[i - 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = _finish(bm, mat, name, bevel=bevel, layer=layer, smooth=smooth); o.location = P(*at); return o
def copy(o, dx=0, dy=0, dz=0, turn=0, about=None, mat=None):
    n = o.copy()
    if mat is not None: n.data = o.data.copy(); n.data.materials.clear(); n.data.materials.append(getattr(mat, 'm', mat))
    bpy.context.scene.collection.objects.link(n)
    if turn:
        c = P(*about) if about else n.location.copy(); r = Matrix.Translation(c) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Translation(-c); bpy.context.view_layer.update(); n.matrix_world = r @ o.matrix_world
    n.location += P(dx, dy, dz); return n
def group(fn, dx=0, dy=0, dz=0, turn=0):
    """build with fn() at the origin, then move everything it made"""
    before = set(bpy.data.objects); fn(); new = [o for o in bpy.data.objects if o not in before]; bpy.context.view_layer.update()
    T = Matrix.Translation(P(dx, dy, dz)) @ Matrix.Rotation(turn, 4, 'Z')
    for o in new: o.matrix_world = T @ o.matrix_world
    return new
def glb(path, at, turn=0, scale=1, layer=None, tint=None):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); new = [o for o in bpy.data.objects if o not in before]; bpy.context.view_layer.update()
    T = Matrix.Translation(P(*at)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(scale, 4)
    for o in new:
        if o.parent is None: o.matrix_world = T @ o.matrix_world
        o['layer'] = layer or Scene.layer
    return new

# ------------------------------------------------------------------ lights
def area(at, to, size, color, watts, shape='RECTANGLE', spread=math.pi, visible=False):
    l = bpy.data.lights.new('a', 'AREA'); l.shape = shape; l.size, l.size_y = size if hasattr(size, '__len__') else (size, size); l.color = color; l.energy = watts; l.spread = spread
    o = bpy.data.objects.new('a', l); o.location = P(*at); o.rotation_euler = (P(*to) - P(*at)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o); o.visible_camera = visible; return o
def point(at, color, watts, r=.03):
    l = bpy.data.lights.new('p', 'POINT'); l.color = color; l.energy = watts; l.shadow_soft_size = r; o = bpy.data.objects.new('p', l); o.location = P(*at); bpy.context.scene.collection.objects.link(o); o.visible_camera = False; return o
def spot(at, to, color, watts, angle=60, blend=.5, r=.03):
    l = bpy.data.lights.new('s', 'SPOT'); l.color = color; l.energy = watts; l.spot_size = math.radians(angle); l.spot_blend = blend; l.shadow_soft_size = r
    o = bpy.data.objects.new('s', l); o.location = P(*at); o.rotation_euler = (P(*to) - P(*at)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o); return o
def sun(direction, color, strength, angle=.02):
    l = bpy.data.lights.new('sun', 'SUN'); l.color = color; l.energy = strength; l.angle = angle; o = bpy.data.objects.new('sun', l); o.rotation_euler = P(*direction).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o); return o

# ------------------------------------------------------------------ render and export
LON, LAT = (-68, 68), (-44, 26)  # degrees covered by a half: across, up. Must match PANO in rooms/kit.ts
def _camera(eye, side, full=False):
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o
    c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; c.clip_start = .02
    if full: a = (-180, 180, -90, 90)
    else: a = (*LON, *LAT)
    c.longitude_min, c.longitude_max, c.latitude_min, c.latitude_max = [math.radians(v) for v in a]
    o.location = P(*eye); o.rotation_euler = (math.pi / 2, 0, 0 if side < 0 else math.pi)  # looks to board -z or +z
    return o
def _render(path, w, h, spp, bounces, exr=True, transparent=True):
    s = bpy.context.scene; c = s.cycles; s.render.resolution_x = w; s.render.resolution_y = h; s.render.resolution_percentage = 100
    c.samples = spp; c.use_adaptive_sampling = True; c.adaptive_threshold = .04; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.max_bounces = bounces; c.diffuse_bounces = min(4, bounces); c.glossy_bounces = 4; c.transmission_bounces = 8; c.transparent_max_bounces = 16; c.sample_clamp_indirect = 4; c.sample_clamp_direct = 40; c.caustics_reflective = False; c.caustics_refractive = False; c.blur_glossy = .5
    s.render.film_transparent = transparent; s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; s.render.image_settings.color_mode = 'RGBA'; s.render.filepath = path
    t = time.time(); bpy.ops.render.render(write_still=True); print(f'  rendered {os.path.basename(path)} {w}x{h} spp{spp} {time.time() - t:.0f}s', flush=True)
def _strips(path, w, h, spp, bounces, n):
    """The same picture in n upright strips with a soft overlap, so no single render hogs the machine."""
    r = bpy.context.scene.render; out = np.zeros((h, w, 4), np.float32); wt = np.zeros((1, w, 1), np.float32); ov = 20
    for i in range(n):
        a, b = max(0, round(w * i / n) - ov), min(w, round(w * (i + 1) / n) + ov); q = f'{path[:-4]}-{i}.exr'
        r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = a / w, b / w, 0, 1
        _render(q, w, h, spp, bounces); p = read(q); os.remove(q); b = a + p.shape[1]; k = np.ones(p.shape[1], np.float32); f = np.linspace(.5 / (2 * ov), 1 - .5 / (2 * ov), 2 * ov)
        if i: k[:2 * ov] = f
        if i < n - 1: k[-2 * ov:] = f[::-1]
        out[:, a:b] += p * k[None, :, None]; wt[:, a:b] += k[None, :, None]; time.sleep(1)
    r.use_border = r.use_crop_to_border = False; out /= np.maximum(wt, 1e-6)
    im = bpy.data.images.new('s', w, h, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(out[::-1].ravel()); im.filepath_raw = path; im.file_format = 'OPEN_EXR'; im.save(); bpy.data.images.remove(im)
def read(path):
    im = bpy.data.images.load(path, check_existing=False); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)[::-1]
def fill(a):
    """(premultiplied in) spread colours into the empty parts by pushing averages down and pulling them back up"""
    pyr = [a[..., :3]]; al = [a[..., 3:]]
    while min(pyr[-1].shape[:2]) > 2:
        c, w = pyr[-1], al[-1]; H, W = c.shape[0] // 2 * 2, c.shape[1] // 2 * 2
        d = lambda q: (q[:H:2, :W:2] + q[1:H:2, :W:2] + q[:H:2, 1:W:2] + q[1:H:2, 1:W:2]) / 4
        c, w = d(c), d(w); n = np.minimum(w * 4, 1) / np.maximum(w, 1e-6); pyr.append(c * n); al.append(w * n)
    out = pyr[-1] / np.maximum(al[-1], 1e-6)
    for c, w in zip(pyr[-2::-1], al[-2::-1]):
        up = out.repeat(2, 0).repeat(2, 1); up = np.pad(up, ((0, max(0, c.shape[0] - up.shape[0])), (0, max(0, c.shape[1] - up.shape[1])), (0, 0)), 'edge')[:c.shape[0], :c.shape[1]]
        out = c + up * (1 - np.clip(w, 0, 1))
    return out
def encode(rgb):
    """radiance x -> sRGB of x/(1+x): fine steps in the dark, headroom for lamps"""
    e = np.clip(rgb, 0, None); e = e / (1 + e); e = np.where(e <= .0031308, e * 12.92, 1.055 * np.maximum(e, 1e-6) ** (1 / 2.4) - .055)
    n = np.random.default_rng(1).random(e.shape) - .5; return (np.clip(e * 255 + .5 + n * .6, 0, 255)).astype(np.uint8)

def objects(): return [o for o in bpy.context.scene.objects if o.type in ('MESH', 'CURVE')]
def side_of(o):
    """which half an object belongs to: 'side' property, else its centre"""
    if 'side' in o: return o['side']
    c = sum((o.matrix_world @ Vector(v) for v in o.bound_box), Vector()) / 8; return -1 if -c.y < 0 else 1

def glare(a):
    """neon bleeding into the air: three soft copies, blurred at quarter size"""
    c = np.minimum(a[..., :3], 12); h, w = c.shape[0] // 4 * 4, c.shape[1] // 4 * 4; q = c[:h, :w].reshape(h // 4, 4, w // 4, 4, 3).mean((1, 3)); out = np.zeros_like(q)
    for sig, k in ((.0035, .55), (.012, .55), (.04, .5)):
        s_ = sig * w / 4; r = int(3 * s_) + 1; g = np.exp(-.5 * (np.arange(-r, r + 1) / s_) ** 2); g /= g.sum(); b = q
        for ax in (0, 1): b = np.apply_along_axis(lambda v: np.convolve(np.pad(v, r), g, 'valid'), ax, b)
        out += k * b
    y = np.clip((np.arange(c.shape[0]) + .5) / 4 - .5, 0, h // 4 - 1); x = np.clip((np.arange(c.shape[1]) + .5) / 4 - .5, 0, w // 4 - 1); y0, x0 = np.minimum(y.astype(int), h // 4 - 2), np.minimum(x.astype(int), w // 4 - 2); fy, fx = (y - y0)[:, None, None], (x - x0)[None, :, None]
    t = out[y0] * (1 - fy) + out[y0 + 1] * fy; return (t[:, x0] * (1 - fx) + t[:, x0 + 1] * fx).astype(np.float32)
def render_half(out, side, layers, width=2048, spp=28, bounces=5, only=None, quality=90, post=False):
    """Writes out/<near|far>-<layer>.webp plus a half size -low version."""
    from PIL import Image
    name = 'near' if side < 0 else 'far'; bpy.context.view_layer.update()
    eye = (EYE[0], EYE[1], EYE[2] * -side); _camera(eye, side); h = round(width * (LAT[1] - LAT[0]) / (LON[1] - LON[0]))
    path = lambda ly: f'/tmp/crok-rooms-a/exr/{os.path.basename(out)}-{name}-{ly}.exr'; os.makedirs('/tmp/crok-rooms-a/exr', exist_ok=True); halo = 0
    for ly in sorted(layers, key=lambda q: q != 'neon'):
        p = path(ly)
        if not (only and ly not in only) and not post and not (os.environ.get('CROK_RESUME') and os.path.exists(p)):
            for o in objects(): o.visible_camera = o.get('layer') == ly
            n = max(1, round(width * spp / 1024 / 10 * width / 1024 * (1.5 if ly == 'shell' else .5)))
            _strips(p, width, h, spp, bounces, n) if n > 1 else _render(p, width, h, spp, bounces)
        if not os.path.exists(p): continue
        a = read(p)
        if ly == 'neon':  # light spreading in the eye and the air: painted onto everything behind the tubes
            halo = glare(a); Image.fromarray(encode(halo)).resize((512, 264), Image.LANCZOS).save(f'{out}/{name}-glare.webp', quality=90)
        im = Image.fromarray(encode(fill(a) + (halo if ly != 'neon' else 0))); im.save(f'{out}/{name}-{ly}.webp', quality=quality, method=5)
        im.resize((width // 2, h // 2), Image.LANCZOS).save(f'{out}/{name}-{ly}-low.webp', quality=82, method=5)

def capture(out, at=(0, .12, 0), w=512, spp=64):
    """Reflection map from the board, as .hdr"""
    for o in objects(): o.visible_camera = o.get('layer') != 'table'
    _camera(at, -1, True); p = '/tmp/crok-rooms-a/exr/env.exr'; os.makedirs(os.path.dirname(p), exist_ok=True); _render(p, w, w // 2, spp, 6, transparent=False); a = read(p)[..., :3]
    # Cycles: image centre looks to -z, right is +x. three's equirect: u = atan(z, x) / 2pi + .5, so its centre looks to +x.
    a = np.roll(a, w // 4, 1)
    m = a.max(-1); e = np.ceil(np.log2(np.maximum(m, 1e-9))); f = 256 / 2.0 ** e; px = np.concatenate([np.clip(a * f[..., None], 0, 255), np.clip(e + 128, 0, 255)[..., None]], -1).astype(np.uint8); px[m < 1e-6] = 0
    open(f'{out}/env.hdr', 'wb').write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n' + f'-Y {w // 2} +X {w}\n'.encode() + px.tobytes())

def ambient_cube(at, spp=48):
    """Six linear colours (+x -x +y -y +z -z): light falling on a white ball at a board-space point, divided by pi."""
    for o in objects(): o.visible_camera = True; o.hide_render = o.get('layer') == 'people'  # the probe stands inside them
    _camera(at, -1, True); p = '/tmp/crok-rooms-a/exr/amb.exr'; _render(p, 64, 32, spp, 5, transparent=False); a = read(p)[..., :3]; h, w = a.shape[:2]
    a = np.minimum(a, 30)
    lat = (.5 - (np.arange(h) + .5) / h) * math.pi; lon = ((np.arange(w) + .5) / w - .5) * math.tau; la, lo = np.meshgrid(lat, lon, indexing='ij')
    d = np.stack([np.cos(la) * np.sin(lo), np.sin(la), -np.cos(la) * np.cos(lo)], -1); dw = np.cos(la) * math.pi / h * math.tau / w
    return [[round(float(v), 4) for v in (a * (np.clip((d @ np.array(n)), 0, None) * dw)[..., None]).sum((0, 1)) / math.pi] for n in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]

def export(path, layers, extra_skip=()):
    """Positions only, one mesh per half and layer. The browser paints them from the renders."""
    dg = bpy.context.evaluated_depsgraph_get(); G = dict(asset=dict(version='2.0'), scene=0, scenes=[{'nodes': []}], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[]); blob = bytearray(); total = 0
    def view(d):
        while len(blob) % 4: blob.append(0)
        G['bufferViews'].append(dict(buffer=0, byteOffset=len(blob), byteLength=len(d))); blob.extend(d); return len(G['bufferViews']) - 1
    for side, nm in ((-1, 'near'), (1, 'far')):
        for ly in layers:
            V, F, n = [], [], 0
            for o in objects():
                if o.get('layer') != ly or side_of(o) != side or o.get('skip'): continue
                e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
                if not len(me.loop_triangles): continue
                w = np.array(o.matrix_world); v = v @ w[:3, :3].T + w[:3, 3]; f = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', f); e.to_mesh_clear()
                V.append(np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)); F.append(f + n); n += len(v)
            if not V: continue
            V = np.concatenate(V).astype('<f4'); F = np.concatenate(F).astype('<u4'); total += len(F) // 3
            G['accessors'] += [dict(bufferView=view(V.tobytes()), componentType=5126, count=len(V), type='VEC3', min=V.min(0).tolist(), max=V.max(0).tolist()), dict(bufferView=view(F.tobytes()), componentType=5125, count=len(F), type='SCALAR')]
            k = len(G['accessors']); G['meshes'].append(dict(name=f'{nm}-{ly}', primitives=[dict(attributes=dict(POSITION=k - 2), indices=k - 1)])); G['nodes'].append(dict(name=f'{nm}-{ly}', mesh=len(G['meshes']) - 1)); G['scenes'][0]['nodes'].append(len(G['nodes']) - 1); print(f'  {nm}-{ly}: {len(F) // 3} tris')
    G['buffers'] = [dict(byteLength=len(blob))]; j = json.dumps(G).encode(); j += b' ' * (-len(j) % 4); blob += b'\0' * (-len(blob) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(blob)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + blob); print('total', total, 'tris')

def preview(path, side, w=1280, spp=24, pitch=-11, fov=54, eye=None, hide=()):
    """Quick straight look from a seat, tone mapped the way the game does it (ACES fit)."""
    from PIL import Image
    s = bpy.context.scene; e = eye or (EYE[0], EYE[1], EYE[2] * -side); c = bpy.data.cameras.new('v'); o = bpy.data.objects.new('v', c); s.collection.objects.link(o); s.camera = o
    c.sensor_fit = 'VERTICAL'; c.angle = math.radians(fov); c.clip_start = .02; o.location = P(*e); o.rotation_euler = (math.pi / 2 + math.radians(pitch), 0, 0 if side < 0 else math.pi)
    for q in objects(): q.visible_camera = q.get('layer') not in hide
    p = '/tmp/crok-rooms-a/exr/prev.exr'; os.makedirs(os.path.dirname(p), exist_ok=True); _render(p, w, w * 9 // 16, spp, 5, transparent=False); Image.fromarray(aces(read(p)[..., :3])).save(path, quality=92)
def aces(x, exposure=1.0):
    x = np.maximum(x, 0) * exposure / .6; A = np.array([[.59719, .35458, .04823], [.076, .90834, .01566], [.0284, .13383, .83777]]); B = np.array([[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]])
    v = x @ A.T; v = (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081); v = np.clip(v @ B.T, 0, 1); v = np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-6) ** (1 / 2.4) - .055); return (v * 255 + .5).astype(np.uint8)

def crowd(room):
    """Posed background people, dumped from the browser (dev page: dev.people()), so they cast real shadows. Never seen by the camera."""
    p = f'/tmp/crok-rooms-a/crowd-{room}.json'
    if not os.path.exists(p): return
    for n, c in json.load(open(p)).items():
        v = np.array(c['p'], float).reshape(-1, 3); f = np.array(c['i'], int).reshape(-1, 3); me = bpy.data.meshes.new(n); me.from_pydata([(x, -z, y) for x, y, z in v], [], f.tolist()); _add(me, plain('m' + n, c['c'], .85), n, 'people')
