"""Things the browser draws live: tables, chairs and the props the jokes move. Real textures, real UVs.
  python props.py [name ...]  ->  /tmp/crok-rooms-a/raw_props/<name>.glb   (then nodetools/opt.mjs)"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from panolib import *
import panolib as L
from PIL import Image, ImageDraw, ImageFilter
F = FLOOR; H = lambda h: F + h; OUT = '/tmp/crok-rooms-a/raw_props'; TMP = '/tmp/crok-rooms-a/proptex'
os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True); T = -.052

def save(a, n, mode='RGB'):
    p = f'{TMP}/{n}.png'; Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), mode).save(p); return p
def blur(a, r): return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 65535).astype(np.uint16).astype(np.int32), 'I').convert('F').filter(ImageFilter.GaussianBlur(r)), np.float32) / 65535 if a.ndim == 2 else a
def normal(h, k):
    gx = np.roll(h, -1, 1) - np.roll(h, 1, 1); gy = np.roll(h, 1, 0) - np.roll(h, -1, 0); n = np.stack([-gx * k, -gy * k, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n * .5 + .5
def mat(name, col=None, color=(1, 1, 1), rough=.5, metal=0, nor=None, orm=None, coat=0, trans=0, alpha=None, nk=1.0, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .15
    def im(p, data=False):
        i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(p, check_existing=True)
        if data: i.image.colorspace_settings.name = 'Non-Color'
        return i
    if col: t.links.new(im(col).outputs[0], b.inputs['Base Color'])
    if nor: n = t.nodes.new('ShaderNodeNormalMap'); n.inputs[0].default_value = nk; t.links.new(im(nor, True).outputs[0], n.inputs[1]); t.links.new(n.outputs[0], b.inputs['Normal'])
    if orm: s = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(im(orm, True).outputs[0], s.inputs[0]); t.links.new(s.outputs[1], b.inputs['Roughness']); t.links.new(s.outputs[2], b.inputs['Metallic'])
    if alpha is not None: b.inputs['Alpha'].default_value = alpha
    if emit: b.inputs['Emission Color'].default_value = (*emit[0], 1); b.inputs['Emission Strength'].default_value = emit[1]
    return m
def uvbox(o, size, grain='x', off=(0, 0)):
    """box projection in board metres with the picture's horizontal along `grain`; modifiers are applied first"""
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); mats = list(o.data.materials)
    n = bpy.data.objects.new(o.name, me); n['layer'] = o['layer']; bpy.context.scene.collection.objects.link(n); bpy.data.objects.remove(o)
    bm = bmesh.new(); bm.from_mesh(me); uv = bm.loops.layers.uv.verify(); ga = 'xyz'.index(grain)
    for f in bm.faces:
        nb = (f.normal.x, f.normal.z, -f.normal.y); a = max(range(3), key=lambda i: abs(nb[i])); ax = [i for i in range(3) if i != a]
        u, w = (ax if ax[0] == ga else ax[::-1]) if ga in ax else ax
        for l in f.loops: c = (l.vert.co.x, l.vert.co.z, -l.vert.co.y); l[uv].uv = (c[u] / size + off[0], c[w] / size + off[1])
    bm.to_mesh(me); bm.free(); return n
def write(name, objs=None):
    """merge by material and export"""
    objs = objs or objects(); by = {}
    for o in objs:
        if o.type == 'CURVE' or o.modifiers: o = uvbox(o, .3)
        by.setdefault(o.data.materials[0].name, []).append(o)
    bpy.ops.object.select_all(action='DESELECT'); out = []
    for k, v in by.items():
        for o in bpy.context.selected_objects: o.select_set(False)
        for o in v: o.select_set(True)
        bpy.context.view_layer.objects.active = v[0]
        if len(v) > 1: bpy.ops.object.join()
        j = bpy.context.view_layer.objects.active; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); j.name = f'{name}-{k}'; out.append(j)
        for l in list(j.data.uv_layers)[1:]: j.data.uv_layers.remove(l)
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_animations=False)
    print(name, sum(len(o.data.polygons) for o in out), 'faces', len(out), 'meshes')

def oak(N=2048, seed=4, rings=True, gain=1.0, name='oak'):
    """table top maps from the generated oak photo: drink rings, scratches, matching roughness and relief"""
    r = np.random.default_rng(seed); im = Image.open(TEX + '/oak_top.png').convert('RGB').resize((N, N), Image.LANCZOS); c = np.asarray(im).astype(np.float32) / 255; g = c.mean(-1)
    low = np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(N / 60)), np.float32) / 255; hi = g - np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(N / 340)), np.float32) / 255
    ring = Image.new('L', (N, N), 0); d = ImageDraw.Draw(ring); scr = Image.new('L', (N, N), 0); s = ImageDraw.Draw(scr); px = N / 1.1
    if rings:
        for (x, y) in ((.10, .12), (.145, .165), (.93, .17), (.08, .90), (.90, .86), (.955, .79), (.30, .045), (.62, .965), (.70, .05)):
            R = r.uniform(.034, .041) * px; a = r.uniform(0, 360); d.arc((x * N - R, y * N - R, x * N + R, y * N + R), a, a + r.uniform(200, 345), int(r.uniform(90, 190)), int(px * r.uniform(.0014, .003)))
    for _ in range(150):
        x, y, a, l = r.uniform(0, N), r.uniform(0, N), r.normal(0, .8), r.exponential(.05) * px; s.line((x, y, x + l * math.cos(a), y + l * math.sin(a)), int(r.uniform(40, 170)), 1 if r.random() < .8 else 2)
    ring = np.asarray(ring.filter(ImageFilter.GaussianBlur(N / 1400)), np.float32) / 255; scr = np.asarray(scr.filter(ImageFilter.GaussianBlur(.6)), np.float32) / 255
    col = c * gain * (1 - .42 * ring[..., None]) ; col = col + scr[..., None] * np.array([.16, .12, .08])
    worn = np.clip((low - low.mean()) / low.std() * .5 + .5, 0, 1); rough = np.clip(.34 + .22 * worn - hi * 1.2 + ring * .10 + scr * .2, .22, .85)
    nor = normal(np.clip(.5 + hi * 1.0 - scr * .12, 0, 1), 3.2 * N / 2048)
    return save(col, name + '_c'), save(nor, name + '_n'), save(np.stack([np.ones_like(rough), rough, np.zeros_like(rough)], -1), name + '_r')

def grain(name, tint, src='wall.walnut'):
    """clean straight-grained timber from a Poly Haven veneer (CC0), stained"""
    im = Image.open(f'{FIT}/{src}.0.col.webp').convert('RGB').rotate(90).resize((1024, 1024), Image.LANCZOS); a = np.asarray(im).astype(np.float32) / 255; g = a.mean(-1, keepdims=True); k = np.clip((g - g.mean()) * 1.9 + 1, .35, 1.6); fine = np.random.default_rng(3).normal(0, 1, (1024, 1024)); fine = np.asarray(Image.fromarray((np.clip(fine * .12 + .5, 0, 1) * 255).astype(np.uint8)).resize((1024, 1024)).filter(ImageFilter.BoxBlur(0)).resize((64, 1024)).resize((1024, 1024), Image.BICUBIC)).astype(np.float32)[..., None] / 255 - .5
    c = np.clip(np.array(tint) * k * (1 + fine * .8), 0, 1); h = c.mean(-1); return mat(name, save(c, name + '_c'), nor=save(normal(h / h.max(), 1.5), name + '_n'), rough=.38, nk=.5, coat=.2)
def bar_oak(): c, n, r = oak(gain=.95); return mat('oak', c, nor=n, orm=r, nk=.8)
def table_bar():
    reset(); o = bar_oak(); s = .55; t = .036
    for i in range(6):  # planks with real gaps
        w = 2 * s / 6; z = -s + (i + .5) * w; e = span(-s, s, T - t, T, z - w / 2 + .0006, z + w / 2 - .0006, o, .0022, seg=2); uvbox(e, 1.1, 'x', (.5, .5))
    for sx in (-1, 1): uvbox(span(sx * (s + .0002), sx * (s + .055), T - t, T - .0004, -s, s, o, .004), 1.1, 'z', (.2, .37 * sx))
    for q in (-1, 1): uvbox(span(-s + .05, s - .05, T - t - .075, T - t, q * (s - .07) - .011, q * (s - .07) + .011, o, .003), 1.1, 'x', (.1, .2)); uvbox(span(q * (s - .05) - .011, q * (s - .05) + .011, T - t - .075, T - t, -s + .07, s - .07, o, .003), 1.1, 'z', (.3, .6))
    for x in (-1, 1):
        for z in (-1, 1):
            uvbox(span(x * (s - .05) - .034, x * (s - .05) + .034, F, T - t, z * (s - .06) - .034, z * (s - .06) + .034, o, .006), .8, 'y', (.31 * x, .17 * z))
    write('table-bar')
def chair_parts(m, tall=.92, seat=None):
    def bar(q, r=.017, smooth=True): uvbox(tube(q, r, m, smooth=smooth, res=3), .5, 'y')
    k = extrude([(-.205, -.19), (.205, -.19), (.222, -.12), (.215, .17), (.19, .195), (-.19, .195), (-.215, .17), (-.222, -.12)], .030, (0, H(.435), 0), m, 'y', .010); uvbox(k, .9, 'z', (.1, .2))
    if seat: uvbox(extrude([(-.185, -.17), (.185, -.17), (.20, -.11), (.193, .15), (.17, .17), (-.17, .17), (-.193, .15), (-.20, -.11)], .034, (0, H(.462), 0), seat, 'y', .016), .4, 'x')
    for sx in (-1, 1):
        bar([(sx * .175, H(.43), -.155), (sx * .19, H(.2), -.18), (sx * .195, F, -.19)], .0175); bar([(sx * .185, F, .24), (sx * .178, H(.42), .185), (sx * .175, H(.62), .19), (sx * .168, H(tall - .02), .262)], .0175)
        bar([(sx * .186, H(.19), -.178), (sx * .182, H(.19), .213)], .0095, False)
    bar([(-.186, H(.25), -.176), (.186, H(.25), -.176)], .0095, False)
    e = extrude([(-.205, H(tall - .125)), (.205, H(tall - .125))] + [(.216 * math.cos(t) ** (.35 if math.cos(t) > 0 else 1) if math.cos(t) >= 0 else -.216 * (-math.cos(t)) ** .35, H(tall - .045) + .068 * math.sin(t)) for t in [i * math.pi / 18 for i in range(19)]], .024, (0, 0, .247), m, 'z', .006); uvbox(e, .7, 'x', (.3, .1))
    for i in range(5): uvbox(box((.036, tall - .56, .012), ((i - 2) * .068, H((.45 + tall - .12) / 2), .212), m, .004, rot=(.10, 0, 0)), .6, 'y', (.2 * i, .1 * i))
def chair_bar():
    reset(); chair_parts(grain('chairwood', (.30, .165, .095))); write('chair-bar')
def pendant():
    reset(); g = mat('enamel', color=(.02, .055, .038), rough=.28, coat=.6); w = mat('inside', color=(.85, .80, .70), rough=.5, emit=((1, .62, .3), .5)); b = mat('bulb', color=(1, .8, .5), emit=((1, .66, .32), 14)); k = mat('cord', color=(.015, .015, .015), rough=.6)
    lathe([(.022, .115), (.03, .105), (.075, .085), (.15, .03), (.162, 0)], (0, 0, 0), g, 56); lathe([(.1612, .0005), (.149, .028), (.074, .083), (.02, .10)], (0, 0, 0), w, 56); lathe([(0, .0), (.028, .02), (.030, .04), (.014, .075), (0, .08)], (0, .012, 0), b, 24); lathe([(0, .112), (.024, .112), (.022, .15), (.008, .16), (0, .16)], (0, 0, 0), k, 24); tube([(0, .15, 0), (0, 1.7, 0)], .0032, k, smooth=False); write('pendant')
def pint():
    reset(); g = mat('glass', color=(.95, .97, .96), rough=.04, alpha=.22); b = mat('beer', color=(.80, .33, .035), rough=.08, emit=((.75, .27, .02), .10)); f = mat('foam', color=(.93, .87, .74), rough=.75)
    lathe([(0, 0), (.029, 0), (.0305, .004), (.036, .10), (.0405, .115), (.0395, .147), (.0385, .147)], (0, 0, 0), g, 32); lathe([(0, .012), (.0282, .012), (.0338, .10), (.0375, .114), (.0380, .122)], (0, 0, 0), b, 32); lathe([(.0381, .122), (.0386, .136), (.030, .139), (0, .138)], (0, 0, 0), f, 32); write('pint')
def dart():
    """point at the origin, flying toward -z"""
    reset(); s = mat('steel', color=(.75, .74, .72), rough=.25, metal=1); b = mat('brass', color=(.75, .52, .2), rough=.3, metal=1); r = mat('flight', color=(.65, .03, .02), rough=.6); X = lambda pr, m: lathe(pr, (0, 0, 0), m, 12, rot=(-math.pi / 2, 0, 0))
    X([(0, 0), (.0012, .008), (.0012, .034)], s); X([(.0012, .034), (.0036, .040), (.0036, .085), (.002, .09)], b); X([(.002, .09), (.0019, .135)], mat('shaft', color=(.03, .03, .03)))
    for a in range(2):
        h = extrude([(-.021, .118), (-.021, .148), (0, .158), (.021, .148), (.021, .118), (0, .102)], .0006, (0, 0, 0), r, 'y', 0)
        if a: h.rotation_euler = (0, math.pi / 2, 0)
    write('dart')
def framed():
    reset(); w = mat('frame', color=(.02, .015, .012), rough=.4); Image.open(TEX + '/pic_boat.png').convert('RGB').resize((512, 384)).save(TMP + '/boat.png'); p = mat('pic', TMP + '/boat.png', rough=.3); m = mat('mount', color=(.6, .54, .4), rough=.9)
    for s in (-1, 1): box((.028, .376, .022), (s * .224, 0, .011), w, .004); box((.42, .028, .022), (0, s * .174, .011), w, .004)
    box((.42, .32, .004), (0, 0, .004), m, 0); quad(((-.175, -.125, .008), (.175, -.125, .008), (.175, .125, .008), (-.175, .125, .008)), p); write('framed-boat')
def table_kitchen():
    reset(); c, n, r = oak(gain=1.0, seed=9, name='pine'); a = np.asarray(Image.open(c)).astype(np.float32) / 255; g = a.mean(-1, keepdims=True); a = np.clip((g + (a - g) * .9) * np.array([1.62, 1.50, 1.32]), 0, 1); o = mat('pine', save(a, 'pine_c2'), nor=n, orm=r, nk=.7); w = mat('paint', color=(.72, .70, .62), rough=.45); s = .55; t = .034
    for i in range(5):
        d = 2 * s / 5; z = -s + (i + .5) * d; uvbox(span(-s - .03, s + .03, T - t, T, z - d / 2 + .0005, z + d / 2 - .0005, o, .003, seg=2), 1.2, 'x', (.5, .5))
    for q in (-1, 1): span(-s + .07, s - .07, T - t - .095, T - t, q * (s - .06) - .011, q * (s - .06) + .011, w, .003); span(q * (s - .06) - .011, q * (s - .06) + .011, T - t - .095, T - t, -s + .07, s - .07, w, .003)
    for x in (-1, 1):
        for z in (-1, 1):
            cx, cz = x * (s - .065), z * (s - .065); span(cx - .034, cx + .034, H(.55), T - t, cz - .034, cz + .034, w, .004); lathe([(0, 0), (.018, 0), (.022, .03), (.030, .10), (.024, .17), (.032, .20), (.034, .36), (.026, .46), (.033, .49), (.022, .52), (.031, .55), (0, .55)], (cx, F, cz), w, 24)
    # runner: rose cotton hanging over the two free sides, under the board
    Image.open(TEX + '/curtain.png').convert('RGB').resize((1024, 1024), Image.LANCZOS).save(TMP + '/rose.png'); m = mat('cotton', TMP + '/rose.png', rough=.95); m.use_backface_culling = False
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('UVMap'); nx, nz = 60, 40; vs = []; X = s + .03; hang = .15; L_ = 2 * (X + hang)
    for i in range(nx + 1):
        u = -L_ / 2 + L_ * i / nx; row = []
        for k in range(nz + 1):
            z = -.27 + .54 * k / nz; over = max(0, abs(u) - X); sg = 1 if u > 0 else -1; x = sg * (min(abs(u), X) + .004 + min(over, .01) * .3 + over * (.10 * math.sin(k * .62 + sg) * .5 + .02)); y = T + .0016 - max(0, over - .003)
            row.append((bm.verts.new(P(x, y, z)), (u / .55, z / .55)))
        vs.append(row)
    for i in range(nx):
        for k in range(nz):
            q = (vs[i][k], vs[i][k + 1], vs[i + 1][k + 1], vs[i + 1][k]); f = bm.faces.new([a for a, _ in q])
            for l, (_, t_) in zip(f.loops, q): l[uv].uv = t_
    L._finish(bm, m, 'runner', smooth=True); write('table-kitchen')
def chair_kitchen():
    reset(); m = grain('honey', (.44, .285, .165)); Image.open(TEX + '/curtain.png').convert('RGB').resize((512, 512), Image.LANCZOS).save(TMP + '/rose2.png'); chair_parts(m, .94, mat('cushion', TMP + '/rose2.png', color=(1, 1, 1), rough=.95)); write('chair-kitchen')
def mug():
    """handle toward +x, foot at the origin"""
    reset(); c = mat('glaze', color=(.72, .66, .54), rough=.22, coat=.5); b = mat('band', color=(.16, .27, .42), rough=.25, coat=.5); k = mat('coffee', color=(.03, .012, .005), rough=.06)
    lathe([(0, .001), (.036, 0), (.041, .005), (.0425, .095), (.041, .099), (.0385, .095), (.037, .012), (0, .010)], (0, 0, 0), c, 36); lathe([(.0424, .060), (.0429, .060), (.0431, .074), (.0426, .074)], (0, 0, 0), b, 36); lathe([(0, .078), (.0383, .078)], (0, 0, 0), k, 28); tube([(.040, .082, 0), (.064, .084, 0), (.078, .058, 0), (.066, .026, 0), (.040, .022, 0)], .0058, c); write('mug')
def toast():
    """upright slice, centre at the origin, faces along z"""
    reset(); n = 256; r = np.random.default_rng(5); y, x = np.mgrid[0:n, 0:n] / n - .5; f = blur_noise(r, n); d = np.sqrt((x * 1.05) ** 2 + (y * .95) ** 2); k = np.clip(1.25 - d * 1.7 + (f - .5) * .9, 0, 1)[..., None]; c = np.array([.88, .74, .52]) * (1 - k) + np.array([.66, .42, .20]) * k; sp = (r.random((n, n)) > .985)[..., None]; c = c * (1 - .35 * sp)
    m = mat('crumb', save(c, 'toast'), rough=.9); q = mat('crust', color=(.36, .19, .08), rough=.8); w, h = .054, .056
    o = [(-w * .92, -h), (w * .92, -h), (w * .96, h * .25), (w * 1.12, h * .5), (w * 1.02, h * .85), (w * .6, h), (-w * .6, h), (-w * 1.02, h * .85), (-w * 1.12, h * .5), (-w * .96, h * .25)]
    a = extrude(o, .0135, (0, 0, 0), q, 'z', .003); b = extrude([(u * .93, v * .93) for u, v in o], .0145, (0, 0, 0), m, 'z', .002); uvbox(b, .13, 'x', (.5, .5)); write('toast')
def blur_noise(r, n):
    a = np.zeros((n, n))
    for s in (8, 16, 40, 90): a += np.asarray(Image.fromarray((r.random((s, s)) * 255).astype(np.uint8)).resize((n, n), Image.BICUBIC)) / 255 / 4
    return a
def fork():
    """held at the origin, tines toward +z, a bite of cherry pie on them"""
    reset(); s = mat('silver', color=(.78, .77, .74), rough=.18, metal=1); c = mat('crustbit', color=(.62, .34, .12), rough=.7); f = mat('filling', color=(.33, .01, .015), rough=.15, coat=.6)
    tube([(0, 0, -.07), (0, .004, 0), (0, -.002, .07), (0, .004, .09)], .0035, s); box((.022, .002, .02), (0, .003, .098), s, .001)
    for i in range(4): tube([(-.009 + i * .006, .003, .106), (-.009 + i * .006, .004, .14)], .0011, s, smooth=False)
    box((.03, .012, .026), (0, .011, .126), f, .005, seg=3); box((.034, .007, .029), (0, .019, .126), c, .003, rot=(.1, .2, 0)); write('fork')
def slice_():
    reset(); p = mat('plate', color=(.82, .80, .74), rough=.18, coat=.5); c = mat('crustbit', color=(.60, .32, .11), rough=.75); f = mat('filling', color=(.33, .01, .015), rough=.15, coat=.6); lathe([(0, 0), (.055, 0), (.092, .012), (.096, .014), (.058, .005), (0, .004)], (0, 0, 0), p, 44); w = [(-.045, .045), (.05, .03), (.01, -.05)]
    extrude(w, .024, (0, .017, 0), f, 'y', .003); extrude([(a * 1.06, b * 1.06) for a, b in w], .008, (0, .032, 0), c, 'y', .003); write('pie-plate')
def drawing():
    """child's drawing with its magnet at the top; the origin is the magnet"""
    reset(); m = mat('sheet', TMP + '/draw1.png', rough=.9); r = mat('mag', color=(.55, .03, .03), rough=.3); quad(((-.115, -.16, 0), (.115, -.16, 0), (.115, .012, 0), (-.115, .012, 0)), m, cuts=6); lathe([(0, 0), (.014, 0), (.015, .004), (.010, .008), (0, .009)], (0, 0, .001), r, 22, rot=(math.pi / 2, 0, 0)); write('drawing')
ALL = dict(table_bar=table_bar, chair_bar=chair_bar, pendant=pendant, pint=pint, dart=dart, framed=framed, table_kitchen=table_kitchen, chair_kitchen=chair_kitchen, mug=mug, toast=toast, fork=fork, slice_=slice_, drawing=drawing)
if __name__ == '__main__':
    for n in sys.argv[1:] or ALL: ALL[n]()
