"""Furniture and clutter used by more than one of the three rooms. Everything is built around the origin on the floor."""
from lib import *
from lib import _mats

ART = [TMP, os.environ.get('CROK_TEX', '/home/claude/concepts/rooms-b'), '/home/claude/concepts/tex']


def art(*names):
    """Finds a supplied picture by any of its names."""
    for k in names:
        for d in ART:
            if os.path.exists(f'{d}/{k}.png'): return f'{d}/{k}.png'
    raise FileNotFoundError(names)


def shrink(p, name, size, q=88, crop=None):
    """Smaller web copy of a picture; crop = fractions (l, t, r, b)."""
    from PIL import Image
    im = Image.open(p).convert('RGB')
    if crop: im = im.crop([int(c * (im.width if i % 2 == 0 else im.height)) for i, c in enumerate(crop)])
    out = f'{TMP}/{name}.jpg'; im.resize(size, Image.LANCZOS).save(out, quality=q); return out


def bumps(p, name, strength=3., rough=(.45, .85)):
    """Normal and roughness maps guessed from a picture's brightness."""
    from PIL import Image
    a = np.asarray(Image.open(p).convert('L'), np.float32) / 255
    k = np.clip((a - a.mean()) / (a.std() * 4) + .5, 0, 1)
    return save_tex(name + '_n.png', normal_from(a, strength)), save_tex(name + '_orm.jpg', orm_map(rough[1] + (rough[0] - rough[1]) * k))


def wood_chair(m, seat=None, slats=4, top=.92):
    """Bistro chair, sitter faces -z (blender +y). Seat top at .45."""
    with Made() as t:
        s = box('seat', 0, .435, 0, .42, .03, .41, seat or m, .012, 3)
        for v in s.data.vertices: v.co.x *= 1 - .12 * max(0, -v.co.y / .2)
        for sx in (-1, 1):
            beam('leg', (.175 * sx, 0, -.18), (.165 * sx, .425, -.165), .034, .034, m, .005)
            for a, b in (((.17 * sx, 0, .2), (.158 * sx, .44, .175)), ((.158 * sx, .43, .175), (.16 * sx, top, .235))): beam('post', a, b, .032, .036, m, .006)
            beam('side', (.172 * sx, .2, -.17), (.163 * sx, .22, .185), .02, .026, m, .004)
            beam('apron', (.16 * sx, .4, -.16), (.15 * sx, .4, .17), .02, .05, m, .003)
        beam('fr', (-.17, .26, -.172), (.17, .26, -.172), .02, .026, m, .004)
        beam('ap', (-.16, .4, -.165), (.16, .4, -.165), .05, .02, m, .003)
        for i in range(slats):
            k = (i + .6) / slats; h = .47 + (top - .47) * k; z = .175 + .06 * (h - .44) / (top - .44); hh = .075 if i == slats - 1 else .035
            quad('slat', [(-.15, h - hh / 2, z), (.15, h - hh / 2, z), (.15, h + hh / 2, z), (-.15, h + hh / 2, z)], m, nx=8, uv=((0, 0), (0, .3), (.06, .3), (.06, 0)),
                 fn=lambda u, v, p: p + Vector((0, -.028 * (1 - (2 * u - 1) ** 2), 0))).modifiers.new('s', 'SOLIDIFY').thickness = .016
    return t.objs


def folding_chair(paint, foot):
    """Pressed-steel folding chair, sitter faces -z."""
    with Made() as t:
        def seat(u, v, p):
            x, y = u * 2 - 1, v * 2 - 1; r = abs(x) ** 4 + abs(y) ** 4
            return p + Vector((0, 0, -.012 * (1 - min(1, r)) - .02 * max(0, r - 1.1)))
        quad('seat', [(-.2, .45, .19), (.2, .45, .19), (.2, .45, -.2), (-.2, .45, -.2)], paint, nx=12, ny=12, uv=((0, 0), (.4, 0), (.4, .4), (0, .4)), fn=seat).modifiers.new('s', 'SOLIDIFY').thickness = .012
        quad('back', [(-.205, .64, .235), (.205, .64, .235), (.2, .83, .262), (-.2, .83, .262)], paint, nx=12, ny=6, uv=((0, 0), (.4, 0), (.4, .2), (0, .2)),
             fn=lambda u, v, p: p + Vector((0, -.045 * (1 - (2 * u - 1) ** 2), 0))).modifiers.new('s', 'SOLIDIFY').thickness = .01
        x = .215
        tube('frame', bent([(-x, .01, -.23), (-x, .44, .06), (-x, .86, .262), (-x * .82, .9, .272), (x * .82, .9, .272), (x, .86, .262), (x, .44, .06), (x, .01, -.23)], .05, 5), .0125, paint, 8)
        for sx in (-1, 1):
            tube('rear', bent([(x * sx * .93, .01, .25), (x * sx * .93, .43, -.1)], .03), .0115, paint, 8)
            tube('link', [(x * sx, .43, .19), (x * sx, .43, -.17)], .008, paint, 6)
            cyl('foot', x * sx, 0, -.235, .017, .03, foot, 10); cyl('foot', x * sx * .93, 0, .253, .016, .03, foot, 10)
        tube('bar', [(-x, .13, -.15), (x, .13, -.15)], .008, paint, 6); tube('bar', [(-x * .93, .13, .15), (x * .93, .13, .15)], .008, paint, 6)
    return t.objs


def folding_table(top, edge, leg, w=1.83, d=.76, h=.74, lm=1.):
    with Made() as t:
        box('top', 0, h - .012, 0, w, .024, d, top, .004, lm=lm)
        for s in (-1, 1):
            box('edge', 0, h - .015, s * d / 2, w + .012, .034, .008, edge, .003); box('edge', s * w / 2, h - .015, 0, .008, .034, d + .012, edge, .003)
            box('apron', 0, h - .05, s * (d / 2 - .04), w - .1, .045, .018, leg, .002); x = s * (w / 2 - .22)
            for q in (-1, 1): tube('leg', bent([(x, h - .04, q * (d / 2 - .08)), (x, .06, q * (d / 2 - .1)), (x, .015, q * (d / 2 - .06))], .03), .014, leg, 8)
            tube('x', [(x, .3, -d / 2 + .1), (x, .3, d / 2 - .1)], .011, leg, 6); tube('b', [(x, .3, 0), (x - s * .35, h - .05, 0)], .009, leg, 6)
    return t.objs


def board_prop(wood, rim, line, x, h, z, discs=None, seed=0):
    """A light crokinole board for background tables; underside at height h."""
    r = random.Random(seed)
    with Made() as t:
        lathe('rim', x, h, z, [(.36, 0), (.39, .004), (.39, .07), (.384, .074), (.372, .074), (.368, .068), (.368, .034), (0, .034)], rim, 40)
        lathe('surf', x, h, z, [(.331, .034), (.331, .05), (.329, .052), (.02, .052), (.018, .046), (0, .046)], wood, 40, cap=False)
        for q in (.305, .203, .1016): lathe('ln', x, h + .0524, z, [(q + .0022, 0), (q, 0)], line, 40, cap=False)
        for i in range(8):
            a = math.pi / 8 + i * math.pi / 4; cyl('peg', x + .1016 * math.sin(a), h + .052, z + .1016 * math.cos(a), .005, .018, line, 8)
        for i in range(11 if discs else 0):
            a = r.random() * 6.28; q = .05 + .27 * r.random() ** .6; cyl('disc', x + q * math.sin(a), h + .052, z + q * math.cos(a), .016, .01, discs[i % 2], 14)
    return t.objs


def mug(x, h, z, m, r=.04, hh=.09, ry=0, liquid=None):
    with Made() as t:
        lathe('mug', x, h, z, [(r * .82, 0), (r * .92, .004), (r, .02), (r, hh - .002), (r - .002, hh), (r - .004, hh - .002), (r - .005, .012), (0, .008)], m, 20)
        a = math.radians(ry); c, s = math.cos(a), math.sin(a)
        tube('hd', bent([(x + (r - .003) * c, h + hh * .8, z + (r - .003) * s), (x + (r + .028) * c, h + hh * .78, z + (r + .028) * s), (x + (r + .024) * c, h + hh * .3, z + (r + .024) * s), (x + (r - .003) * c, h + hh * .24, z + (r - .003) * s)], .016, 3), .0048, m, 6)
        if liquid: lathe('liq', x, h, z, [(r - .005, hh * .8), (0, hh * .8)], liquid, 16, cap=False)
    return t.objs


def tumbler(x, h, z, glass, liquid=None, r=.036, hh=.115, ice=None):
    with Made() as t:
        lathe('gl', x, h, z, [(0, 0), (r * .86, 0), (r * .88, .003), (r, hh), (r - .0022, hh), (r * .88 - .0024, .012), (0, .01)], glass, 24, cap=False)
        if liquid: lathe('lq', x, h, z, [(0, .0105), (r * .88 - .003, .0125), (r - .004, hh * .7), (0, hh * .7)], liquid, 20, cap=False)
        for i in range(3 if ice else 0): box('ice', x + .013 * math.cos(i * 2.1), h + hh * .68, z + .013 * math.sin(i * 2.1), .02, .02, .02, ice, .003, rot=(20 * i, 30 * i, 40 * i))
    return t.objs


def frame(x, h, z, w, hh, m, pic, ry=0, d=.022, b=.025, uv=((0, 0), (1, 0), (1, 1), (0, 1))):
    """Framed picture facing +z, turned by ry about up."""
    with Made() as t:
        for s in (-1, 1):
            box('f', s * (w / 2 + b / 2), 0, 0, b, hh + 2 * b, d, m, .003); box('f', 0, s * (hh / 2 + b / 2), 0, w, b, d, m, .003)
        quad('pic', [(-w / 2, -hh / 2, .002), (w / 2, -hh / 2, .002), (w / 2, hh / 2, .002), (-w / 2, hh / 2, .002)], pic, uv=uv)
    return group(t.objs, x, h, z, ry)


def cable(a, b, sag, r, m, n=14):
    A, B = Vector(a), Vector(b)
    return tube('cable', [A.lerp(B, i / n) - Vector((0, sag * 4 * (i / n) * (1 - i / n), 0)) for i in range(n + 1)], r, m, 6)


def picture_wall(name, path, az, strength, span=120, R=30, horizon=.5, eye=1.252, tint=(1, 1, 1)):
    """Emissive curved picture for bake light and reflections. az = degrees, 0 faces +z, 180 faces -z. Continues mirrored past both sides.
    The page builds its own copy with the same numbers (baked.ts backdrop)."""
    m = mat('bd_' + name, (0, 0, 0), emit=(1, 1, 1), estr=strength); nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Specular IOR Level'].default_value = 0
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = _img(path); nt.links.new(t.outputs[0], b.inputs['Emission Color']); m.use_backface_culling = False
    asp = t.image.size[0] / t.image.size[1]; hh = R * math.radians(span / asp); bm = bmesh.new(); ul = bm.loops.layers.uv.new('UVMap'); n = 72; v = []; W = 180 / span
    for i in range(n + 1):
        a = math.radians(az + (i / n - .5) * 180); v.append([bm.verts.new((R * math.sin(a), -R * math.cos(a), eye + FLOOR + (j - horizon) * hh)) for j in (0, 1)])
    fold = lambda u: 1 - abs((u % 2) - 1)
    for i in range(n):
        f = bm.faces.new((v[i][0], v[i + 1][0], v[i + 1][1], v[i][1])); u = [fold(1 - (.5 + (k / n - .5) * W)) for k in (i, i + 1)]
        for l, q in zip(f.loops, ((u[0], 0), (u[1], 0), (u[1], 1), (u[0], 1))): l[ul].uv = q
    o = obj('BD_' + name, bm, m, uv=False); o.visible_shadow = False; return o


def _img(p):
    return bpy.data.images.load(p, check_existing=True)


def cloth(name, color, scale=.35, rough=.9):
    """Linen weave in any colour (the Poly Haven one is blue, so its colour map is greyed first)."""
    if name in _mats: return _mats[name]
    from PIL import Image
    p = f'{TMP}/linen_grey.jpg'
    if not os.path.exists(p):
        m = mat('_linen', fit='fabric.linen'); i = next(n.image for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.outputs[0].links and n.outputs[0].links[0].to_node.type != 'SEPARATE_COLOR' and 'nor' not in n.image.name and 'arm' not in n.image.name)
        nr = next(n.image for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and 'nor' in n.image.name); i.save(filepath=f'{TMP}/li.png'); nr.save(filepath=f'{TMP}/linen_n.png')
        a = np.asarray(Image.open(f'{TMP}/li.png').convert('L'), np.float32); a = np.clip(a / a.mean() * 215, 0, 255); Image.fromarray(a.astype(np.uint8)).convert('RGB').save(p, quality=90)
    return mat(name, color, rough, img=p, nrm=f'{TMP}/linen_n.png', scale=scale)
