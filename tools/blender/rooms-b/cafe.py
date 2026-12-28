"""Board game cafe on a bright grey day. -z = brick, game shelves, bar on the left. +z = street windows."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props import *
XL, XR, ZB, ZF, H = -4.3, 3.6, -5.4, 3.5, 3.3
RULE, CHESS, SIDE = (1.72, -2.52), (1.75, 2.0), (-1.9, 2.3)


def materials():
    g = globals()
    g['BRICK'] = mat('brick', (.90, .78, .72), fit='wall.brick-red', scale=1.0, nstr=1.3)
    g['FLOORW'] = mat('floorw', (1.5, 1.1, .85), fit='floor.walnut', scale=1.6)
    p = shrink(art('oak_top'), 'oaktop', (1024, 1024)); n, o = bumps(p, 'oaktop', 2.0, (.30, .55)); g['OAKTOP'] = mat('oaktop', (1.5, 1.3, 1.1), img=p, nrm=n, orm=o, scale=1.25)
    g['TIMBER'] = mat('timber', (1.0, .66, .40), fit='wall.oak', scale=.9, nstr=2.); g['CHAIR'] = mat('chairwood', (.42, .24, .15), fit='wall.oak', scale=.7); g['PAD'] = mat('leather', (.5, .5, .5), fit='fabric.leather', scale=.5)
    g['BARW'] = mat('barwood', (.62, .42, .30), fit='floor.walnut', scale=1.1); g['BLACK'] = mat('blackmetal', (.03, .03, .032), .42, .5); g['STEEL'] = mat('steel', (.62, .62, .62), .25, 1.); g['CHROME'] = mat('chrome', (.75, .75, .75), .12, 1.)
    g['CEIL'] = mat('ceilpaint', (.10, .095, .09), .9); g['DUCT'] = mat('duct', (.55, .56, .57), .38, 1.)
    g['PLAST'] = mat('plaster', (1.3, 1.22, 1.08), fit='wall.plaster-white', scale=2.)
    g['ATLAS'] = mat('boxes', img=shrink(art('boxes'), 'boxes', (1024, 1024)), rough=.42)
    g['BACK'] = mat('backbar', (1, .95, .88), img=shrink(art('backbar'), 'backbar', (1024, 576)), rough=.5); g['PRINT'] = mat('prints', img=shrink(art('prints'), 'prints', (768, 768)), rough=.35)
    g['CREAM'] = mat('cream', (.78, .72, .62), .3); g['BLUE'] = mat('bluec', (.08, .16, .24), .3); g['TERR'] = mat('terracotta', (.50, .20, .10), .8)
    g['COFFEE'] = mat('coffee', (.07, .025, .01), .1); g['BULB'] = mat('bulb', (1, .8, .5), emit=(1, .62, .26), estr=22); g['BGLASS'] = mat('bglass', (.9, .7, .45), .05, alpha=.2, double=True)
    g['GLASS'] = mat('glass', (.5, .55, .55), .04, alpha=.10, double=True); g['CARD'] = mat('cardbox', (.45, .32, .20), .85); g['PAPER'] = mat('paper', (.80, .77, .70), .8); g['LEAF'] = mat('leaf', (.07, .17, .045), .45, double=True)
    w = 256; y, x = np.mgrid[0:w, 0:w]; c = np.where(((x * 8 // w) + (y * 8 // w)) % 2 == 0, .78, .16)[..., None] * np.array([1, .78, .52]); g['CHECK'] = mat('chess', img=save_tex('chess.png', c), rough=.4)
    g['PW'] = mat('piecew', (.70, .55, .34), .4); g['PB'] = mat('pieceb', (.05, .03, .02), .35); g['WALL'] = mat('greywall', (.17, .19, .19), .7)


def gamebox(x, h, z, w, hh, d, cell, ry=0, front='z', spine=False):
    """Printed box, picture on the top and front faces, plain edge colours from the same cell."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); ul = bm.loops.layers.uv.new('UVMap'); cx, cy = cell % 4, cell // 4; e = rnd.random(); plain = rnd.random() < .6
    for f in bm.faces:
        n = f.normal.copy(); big = (abs(n.z) > .5) if front == 'z' else (n.y < -.5)
        for l in f.loops:
            c = l.vert.co; u, v = (c.x + .5, c.y + .5) if abs(n.z) > .5 else (c.x + .5, c.z + .5) if abs(n.y) > .5 else (c.y + .5, c.z + .5)
            if not big: u, v = (.10 + e * .8 + .05 * u, .3 + e * .35 + .03 * v) if plain else (.08 + .84 * u, .62 + .16 * v)
            else: u, v = .04 + .92 * u, .04 + .92 * v
            l[ul].uv = ((cx + u) / 4, (cy + v) / 4)
    for v in bm.verts: v.co = Vector((v.co.x * w, v.co.y * d, v.co.z * hh))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=.002, segments=1, affect='EDGES')
    o = obj('gb', bm, ATLAS, uv=False); o.location = V(x, h + hh / 2, z); o.rotation_euler.z = math.radians(ry); return o


def game_shelf(x, z, ry, w=1.9, rows=5, seed=0, hh=2.05):
    r = random.Random(seed)
    with Made() as t:
        for s in (-1, 0, 1): box('up', s * w / 2, hh / 2, 0, .035, hh, .34, BLACK, .003)
        for i in range(rows + 1): box('sh', 0, .06 + i * (hh - .08) / rows, 0, w, .025, .34, CHAIR, .003)
        gap = (hh - .08) / rows
        for i in range(rows):
            for s in (-1, 1):
                x0 = -w / 2 + .03 if s < 0 else .03; x1 = x0 + w / 2 - .06; b = .073 + i * gap; mode = r.random()
                while x0 < x1 - .06:
                    if mode < .55:  # flat stack
                        bw = min(r.choice((.26, .30, .22)), x1 - x0); k = 0
                        if bw < .15: break
                        while k < gap - .09: bh = r.choice((.045, .06, .072, .05)); gamebox(x0 + bw / 2 + r.uniform(-.005, .005), b + k, .02 + r.uniform(-.015, .02), bw - .01, bh, .28, r.randrange(16), r.uniform(-2.5, 2.5)); k += bh + .001
                        x0 += bw + .015
                    elif mode < .7: gamebox(x0 + .13, b, .05, .26, .26, .05, r.randrange(16), 0, 'y'); x0 += .29
                    else:  # upright, spines out
                        n = r.randint(2, 5)
                        for _ in range(n):
                            bw = r.choice((.05, .065, .08))
                            if x0 + bw > x1: break
                            gamebox(x0 + bw / 2, b, .02 + r.uniform(-.01, .02), bw, r.choice((.26, .29, .24)), .27, r.randrange(16)); x0 += bw + .002
                    mode = r.random()
    return group(t.objs, x, 0, z, ry)


def cafe_table(x, z, w=.8, d=.7, m=None):
    with Made() as t:
        box('ttop', 0, .72, 0, w, .036, d, m or OAKTOP, .008, 3, lm=1.3); cyl('tcol', 0, .03, 0, .035, .67, BLACK, 16); box('tpl', 0, .695, 0, .3, .014, .3, BLACK, .002)
        for a in (45, 135): box('tft', 0, .02, 0, .62, .03, .07, BLACK, .008, rot=(0, 0, a))
    return group(t.objs, x, 0, z)


def edison(x, h, z):
    cyl('cd', x, h + .17, z, .003, H - h - .17, BLACK, 6); lathe('cap', x, h + .10, z, [(.02, 0), (.022, .05), (.012, .075), (0, .08)], mat('brass', (.6, .4, .15), .3, 1.), 16, cap=False)
    lathe('bg', x, h, z, [(0, -.03), (.03, -.02), (.045, .02), (.036, .07), (.02, .105)], BGLASS, 18, cap=False)
    for i in range(3): a = i * 2.1; tube('fil', [(x + .008 * math.cos(a), h + .09, z + .008 * math.sin(a)), (x + .018 * math.cos(a), h + .0, z + .018 * math.sin(a))], .0016, BULB, 5)


def vine(x, h, z, n=9, L=.7, seed=0):
    """Hanging pothos in a clay pot."""
    r = random.Random(seed); lathe('vp', x, h, z, [(.0, 0), (.07, 0), (.095, .13), (.1, .135), (.1, .155), (.088, .155), (.085, .13), (0, .13)], TERR, 20, cap=False)
    for i in range(3): a = i * 2.094; tube('vs', [(x + .1 * math.cos(a), h + .15, z + .1 * math.sin(a)), (x, h + .5, z)], .002, BLACK, 4)
    bm = bmesh.new()
    for i in range(n):
        a = r.random() * 6.28; l = L * r.uniform(.3, 1); p = Vector((math.cos(a) * .07, math.sin(a) * .07, .16)); k = int(l / .045) + 3
        for j in range(k):
            q = j / k; d = Vector((math.cos(a) * .035 * max(0, 1 - q * 3), math.sin(a) * .035 * max(0, 1 - q * 3), .02 if q < .12 else -.045)); p = p + d + Vector((r.uniform(-.008, .008), r.uniform(-.008, .008), 0))
            s = r.uniform(.035, .06); b = r.random() * 6.28; o = Vector((math.cos(b), math.sin(b), -.35)).normalized(); e = o.cross(Vector((0, 0, 1))).normalized(); up = e.cross(o)
            c = [p, p + o * s * .35 + e * s * .42 + up * .006, p + o * s * .75 + e * s * .3, p + o * s * 1.15 - up * .012, p + o * s * .75 - e * s * .3, p + o * s * .35 - e * s * .42 + up * .006]; m = p + o * s * .55 - up * .006
            V_ = [bm.verts.new(v) for v in c]; mv = bm.verts.new(m)
            for u in range(6): bm.faces.new((V_[u], V_[(u + 1) % 6], mv)).smooth = True
    ob = obj('vine', bm, LEAF, lm=.4); ob.location = V(x, h, z)


def espresso(x, h, z, ry):
    with Made() as t:
        box('body', 0, .27, 0, .78, .34, .42, STEEL, .03, 4); box('trim', 0, .43, .0, .80, .03, .45, BLACK, .012, 3); box('legs', 0, .05, -.03, .74, .09, .36, BLACK, .01); box('tray', 0, .10, .22, .72, .03, .16, STEEL, .006); box('pan', 0, .33, .214, .7, .09, .01, BLACK, .003)
        for i in (-.2, .2):
            cyl('grp', i, .205, .24, .036, .06, CHROME, 18); tube('pf', [(i, .20, .25), (i, .19, .40)], [.011, .014], BLACK, 8); cyl('pfb', i, .185, .25, .034, .025, CHROME, 18)
        for i in (-.36, .36): tube('wand', bent([(i, .36, .2), (i, .34, .30), (i, .13, .29)], .03), .006, CHROME, 6); lathe('kn', i, .36, .23, [(.02, 0), (.022, .025), (0, .027)], BLACK, 12, rot=(90, 0, 0))
        for i in range(12): mug(-.3 + (i % 6) * .115, .445, -.06 + (i // 6) * .12, CREAM, .038, .065, 40 * i)
        for i in range(4): cyl('btn', -.12 + i * .08, .33, .222, .012, .006, CREAM, 10, rot=(90, 0, 0))
    group(t.objs, x, h, z, ry)


def piece(x, h, z, m, kind):
    hh = (.035, .042, .05, .058)[kind]; lathe('pc', x, h, z, [(.011, 0), (.011, .004), (.006, .009), (.0045, hh * .6), (.0075, hh * .68), (.004, hh * .72), (.007 if kind != 1 else .008, hh * .88), (0, hh)], m, 10)


def build():
    reset(); materials()
    quad('floor', [(XL, 0, ZF), (XR, 0, ZF), (XR, 0, ZB), (XL, 0, ZB)], FLOORW, uv=((0, 0), ((XR - XL) / 1.6, 0), ((XR - XL) / 1.6, (ZF - ZB) / 1.6), (0, (ZF - ZB) / 1.6)))
    quad('ceil', [(XL, H, ZB), (XR, H, ZB), (XR, H, ZF), (XL, H, ZF)], CEIL, lm=.4)
    def bw(a, b, h0=0, h1=H, m=None):
        L = math.dist(a, b); q = 1 if not m else 1 / m['tile']; quad('bw', [(a[0], h0, a[1]), (b[0], h0, b[1]), (b[0], h1, b[1]), (a[0], h1, a[1])], m or BRICK, uv=((0, h0 * q), (L * q, h0 * q), (L * q, h1 * q), (0, h1 * q)))
    bw((XL, ZB), (XR, ZB)); bw((XL, ZF), (XL, ZB), m=PLAST); bw((XR, ZB), (XR, .2)); bw((XR, .2), (XR, ZF), 0, .75); bw((XR, .2), (XR, ZF), 2.75, H)
    # beams, duct, timber posts
    for z in (-4.2, -2.0, .4, 2.7): box('beam', (XL + XR) / 2, H - .14, z, XR - XL, .24, .16, TIMBER, .012, 3, lm=.7)
    tube('duct', [(-1.0, H - .42, ZB), (-1.0, H - .42, ZF)], .17, DUCT, 20, lm=.5)
    for i in range(6): lathe('ring', -1.0, H - .42, ZB + .6 + i * 1.5, [(.172, 0), (.18, .01), (.18, .03), (.172, .04)], DUCT, 20, cap=False, rot=(90, 0, 0), lm=.4)
    for x, z in ((-1.5, -2.0), (-1.5, 2.7)):
        box('post', x, (H - .26) / 2, z, .2, H - .26, .2, TIMBER, .012, 3, uvrot=True); box('shoe', x, .06, z, .23, .12, .23, BLACK, .006)
    # bar on the left
    bx, z0, z1 = -2.95, -4.9, -.9; L = z1 - z0; zc = (z0 + z1) / 2
    box('front', bx + .28, .5, zc, .04, 1.0, L, BARW, .004); box('end', bx, .5, z1 - .02, .6, 1.0, .04, BARW, .004); box('top', bx, 1.03, zc, .74, .05, L + .1, OAKTOP, .012, 3, lm=1.2); tube('rail', [(bx + .42, .2, z0), (bx + .42, .2, z1)], .02, mat('brass', (.6, .4, .15), .3, 1.), 10)
    quad('back', [(XL + .02, 1.05, -1.0), (XL + .02, 1.05, -4.7), (XL + .02, 2.75, -4.7), (XL + .02, 2.75, -1.0)], BACK); box('bcab', XL + .22, .5, zc, .42, 1.0, L, BARW, .006); box('bct', XL + .23, 1.02, zc, .46, .04, L, OAKTOP, .008)
    espresso(XL + .25, 1.04, -2.1, 90); lathe('grind', XL + .28, 1.04, -1.35, [(.08, 0), (.08, .2), (.05, .22), (.05, .27), (.1, .42), (.1, .44), (0, .45)], BLACK, 20, cap=False)
    for i in range(5): mug(bx + .05 + .1 * (i % 2), 1.055, -1.3 - .13 * i, (CREAM, BLUE)[i % 2], ry=70 * i)
    lathe('jar', bx - .1, 1.055, -2.6, [(.07, 0), (.075, .02), (.075, .2), (.06, .22), (.06, .235)], GLASS, 20, cap=False); lathe('cook', bx - .1, 1.06, -2.6, [(0, 0), (.066, 0), (.066, .12), (0, .13)], mat('biscuit', (.40, .22, .09), .9), 14, cap=False); lathe('till', bx - .05, 1.055, -3.4, [(.0, 0), (.1, 0), (.1, .02), (.02, .03), (.02, .1), (0, .1)], BLACK, 16, cap=False); box('scr', bx - .05, 1.28, -3.4, .03, .22, .3, BLACK, .008, rot=(0, -12, 0))
    for z in (-1.5, -2.35, -3.2): fit('stool.bar-metal', bx + .75, 0, z, 90 + z * 9, .78, lite=True)
    # games
    game_shelf(.35, ZB + .19, 0, 2.0, 5, 1); game_shelf(2.45, ZB + .19, 0, 2.0, 5, 2); game_shelf(-1.7, ZB + .19, 0, 1.9, 5, 3)
    for i, (x, h, w) in enumerate(((3.565, 1.65, .5), (3.565, 1.75, .36))):
        frame(x, h, -3.3 + i * .95, w, w, BLACK, PRINT, 90 + 180, uv=[(u * .5 + .5 * i, v * .5 + .5) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))])
    frame(XR - .03, 1.5, -.55, .55, .55, BLACK, PRINT, 270, uv=[(u * .5 + .5, v * .5) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))])
    # street windows at +z and on the right
    def window(a, b, h0, h1, n):
        A, B = Vector((a[0], 0, a[1])), Vector((b[0], 0, b[1])); d = (B - A); ang = math.degrees(math.atan2(-d.z, d.x)); L = d.length
        with Made() as t:
            for i in range(n + 1): box('mu', -L / 2 + i * L / n, (h0 + h1) / 2, 0, .06, h1 - h0, .09, BLACK, .005)
            for h in (h0 + .03, h1 - .03, h1 - .55): box('mr', 0, h, 0, L, .06, .08, BLACK, .005)
            quad('gl', [(-L / 2, h0, .02), (L / 2, h0, .02), (L / 2, h1, .02), (-L / 2, h1, .02)], GLASS, lm=.3)
        group(t.objs, (a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, ang)
    window((XL + .5, ZF), (1.9, ZF), .55, 2.85, 5); window((XR, .3), (XR, ZF - .1), .75, 2.75, 3)
    bw((XR, ZF), (3.0, ZF)); bw((1.95, ZF), (XL, ZF), 0, .55); bw((3.0, ZF), (XL, ZF), 2.85, H); bw((XL + .5, ZF), (XL, ZF), .55, 2.85)
    box('djb', 2.945, 1.45, ZF, .12, 2.9, .1, BLACK, .004); box('djb', 1.95, 1.45, ZF, .1, 2.9, .1, BLACK, .004); box('dsill', 2.45, .02, ZF, 1.0, .06, .12, BLACK, .004)
    for x in (2.045, 2.855): box('dst', x, 1.05, ZF, .11, 2.1, .05, BLACK, .006)
    for h, hh in ((.19, .34), (2.04, .12), (1.0, .06)): box('drl', 2.45, h, ZF, .72, hh, .05, BLACK, .006)
    quad('dg', [(2.8, .35, ZF - .03), (2.1, .35, ZF - .03), (2.1, 1.98, ZF - .03), (2.8, 1.98, ZF - .03)], mat('doorsky', (.4, .45, .5), .08, emit=(.55, .6, .62), estr=1.0)); box('dt', 2.45, 2.47, ZF, .98, .76, .06, BLACK, .004); tube('dh', bent([(2.08, .95, ZF - .03), (2.08, .95, ZF - .09), (2.08, 1.3, ZF - .09), (2.08, 1.3, ZF - .03)], .02), .009, mat('brass', (.6, .4, .15), .3, 1.), 8)
    box('sill', -.95, .565, ZF - .2, 5.6, .04, .4, OAKTOP, .01, 3); fit('plant.floor-02', -2.9, .585, ZF - .22, 30, .62, lm=.5, dec=.6); fit('plant.table', -.55, .585, ZF - .2, 0, 1.2, lm=.5, lite=True); fit('plant.table', .15, .585, ZF - .22, 90, .95, lm=.5, lite=True); fit('plant.floor-tall', 3.15, 0, .15, 20, 1.05, lm=.5, dec=.55); fit('plant.floor-tall', -3.7, 0, 1.0, 200, 1.1, lm=.5, dec=.5)
    for i in range(3): gamebox(.95, .585 + .062 * i, ZF - .2, .3, .06, .3, 3 + 5 * i, 8 * i - 6)
    vine(-1.5 + .2, 1.95, -2.0 + .2, 12, .85, 1); vine(-1.0, 2.05, ZF - .35, 11, .7, 2); vine(.9, 2.15, ZF - .35, 9, .6, 3); vine(3.2, 1.95, -1.5, 10, .8, 4)
    # tables and chairs
    ch = wood_chair(CHAIR, slats=5, top=.94)
    near = set(bpy.data.objects)
    box('mtop', 0, .721, 0, 1.2, .038, 1.12, OAKTOP, .01, 4, lm=2.3)
    for s in (-1, 1):
        box('mapr', 0, .665, s * .47, 1.0, .08, .024, CHAIR, .003)
        for q in (-1, 1): box('mleg', s * .52, .35, q * .47, .062, .70, .062, CHAIR, .008)
    dupgroup(ch, 0, 0, .85); dupgroup(ch, 0, 0, -.85, 180); mug(.47, .7405, -.42, CREAM, liquid=COFFEE, ry=200); mug(-.47, .7405, .42, BLUE, liquid=COFFEE, ry=20)
    for o in set(bpy.data.objects) - near: o['near'] = 1
    for (x, z), w in ((RULE, 1.0), (CHESS, .8), (SIDE, .8)): cafe_table(x, z, w, .74)
    for s in (-1, 1): dupgroup(ch, RULE[0] + s * .78, 0, RULE[1], 90 * s)
    dupgroup(ch, CHESS[0] - .62, 0, CHESS[1], -90); dupgroup(ch, CHESS[0] + .68, 0, CHESS[1], 90)
    dupgroup(ch, SIDE[0] - .62, 0, SIDE[1], -80); dupgroup(ch, SIDE[0] + .70, 0, SIDE[1] + .1, 115)
    box('cb', CHESS[0], .7475, CHESS[1], .40, .018, .40, CHAIR, .003); quad('cq', [(CHESS[0] - .18, .757, CHESS[1] + .18), (CHESS[0] + .18, .757, CHESS[1] + .18), (CHESS[0] + .18, .757, CHESS[1] - .18), (CHESS[0] - .18, .757, CHESS[1] - .18)], CHECK)
    r = random.Random(9)
    for side, m in ((-1, PB), (1, PW)):
        for row in (0, 1):
            for c in range(8):
                if c in (3, 4): continue  # the moving pieces stand here
                if side == 1 and r.random() < .55 and row == 1 or r.random() < .15: continue
                piece(CHESS[0] + side * (.1575 - row * .045), .757, CHESS[1] - .1575 + c * .045, m, 0 if row else r.randint(1, 3))
    for i in range(6): piece(CHESS[0] - .24 - .02 * (i % 2), .74, CHESS[1] - .28 + i * .022, PW, i % 3)
    mug(CHESS[0] + .24, .74, CHESS[1] + .27, CREAM, liquid=COFFEE); mug(RULE[0] + .41, .74, RULE[1] - .28, BLUE, liquid=COFFEE); mug(RULE[0] - .41, .74, RULE[1] + .28, CREAM, liquid=COFFEE)
    for i in range(9): box('token', RULE[0] - .38 + r.uniform(-.06, .1), .744, RULE[1] - .3 + r.uniform(0, .12), .018, .01, .018, (BLUE, TERR, CREAM)[i % 3], .003, rot=(0, 0, 40 * i))
    gamebox(RULE[0] + .37, .74, RULE[1] + .20, .2, .06, .2, 7, 8); gamebox(SIDE[0] - .05, .74, SIDE[1] - .05, .3, .06, .3, 2, 20); gamebox(SIDE[0] - .03, .80, SIDE[1] - .04, .26, .05, .26, 9, 8); mug(SIDE[0] + .25, .74, SIDE[1] + .2, BLUE, liquid=COFFEE)
    for o in fit('decor.books', 2.6, .585, ZF - .2, 180, .9, lm=.4, lite=True, dec=.12), : pass
    # lamps
    for x, h, z in LAMPS: edison(x, h, z)
    for x, z in PEND: fit('light.pendant-industrial', x, 1.78, z, 0, .62, lm=.5, lite=True, tint=(.35, .38, .33)); cyl('cord', x, 2.6, z, .004, H - 2.6, BLACK, 6)
    for o in ch: bpy.data.objects.remove(o)


LAMPS = [(-2.75, 2.1, -1.6), (-2.75, 2.1, -2.9), (-2.75, 2.1, -4.2), (-.4, 2.25, -3.9)]
PEND = [(1.72, -2.52), (1.75, 2.0), (-1.9, 2.3)]
KEY = dict(x=.0, h=2.02, z=.0, candela=5, color=(1, .80, .56), angle=.80)


def lights():
    picture_wall('street', art('bd_street_day', 'street_day'), 0, 2.6, 95, 30, horizon=.36); picture_wall('street2', art('bd_street_day', 'street_day'), 90, 2.6, 95, 29, horizon=.36)
    bg = bpy.context.scene.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (.75, .85, 1, 1); bg.inputs[1].default_value = 2.2
    area('win', -.9, 1.7, ZF + .15, 5.2, 2.2, 190, (.86, .93, 1), look=(0, -.25, -1)); area('win2', XR + .15, 1.75, 1.9, 3, 1.9, 90, (.86, .93, 1), look=(-1, -.25, 0))
    for x, h, z in LAMPS: point('ed', x, h + .03, z, 16, (1, .66, .34), .03)
    for x, z in PEND: spot('pd', x, 1.92, z, 9, (1, .78, .52), (x, .7, z), 1.05, .05)
    area('bar', XL + .5, 2.85, -2.9, 3.4, .1, 40, (1, .72, .42), look=(-.35, -1, 0)); area('fill', 0, 3.0, -2.6, 5.5, 5, 190, (1, .86, .68))
    return spot('key', KEY['x'], KEY['h'], KEY['z'], KEY['candela'], KEY['color'], angle=KEY['angle'], r=.06)


PROBES = {'rule': (1.72, 1.0, -2.52), 'walk': (-.2, 1.1, -1.9), 'chess': (1.75, 1.0, 2.0), 'side': (-1.9, 1.0, 2.3)}
PEOPLE = [(RULE[0] - .8, 0, RULE[1]), (RULE[0] + .8, 0, RULE[1]), (CHESS[0] + .7, 0, CHESS[1])]


def props():
    """Moving pieces, each round its own pivot at y = 0 in the file."""
    reset(); materials(); O = -FLOOR; out = {}
    for i, (c, w, hh) in enumerate(((0, .30, .07), (6, .29, .06), (12, .30, .075), (5, .27, .055), (13, .30, .065), (9, .28, .06), (2, .12, .04))):
        out[f'box{i}'] = [gamebox(0, O, 0, w, hh, w * .98, c)]
    for k, m, n in ((3, PW, 'king'), (2, PW, 'bishop'), (3, PB, 'queen')):
        with Made() as t: piece(0, O, 0, m, k)
        if n == 'king':
            with Made() as u: box('x', 0, O + .064, 0, .003, .012, .003, PW, 0); box('x', 0, O + .066, 0, .009, .003, .003, PW, 0)
            t.objs += u.objs
        out[n] = t.objs
    w = 256; y, x = np.mgrid[0:512, 0:w]; pg = np.ones((512, w, 3)) * [.83, .78, .67]; r = np.random.default_rng(2)
    for ln in range(28):  # grey lines that only look like print
        yy = 40 + ln * 16; end = int(w * r.uniform(.6, .92)); pg[yy:yy + 5, 20:end] *= (.62 + .3 * r.random((1, end - 20, 1)))
    pg[60:150, 130:236] = [.55, .60, .55]
    PG = mat('page', img=save_tex('page.jpg', pg), rough=.85); CV = mat('cover', (.13, .02, .03), .55); ED = mat('pageedge', (.70, .64, .52), .9)
    # open rulebook as two hinged halves: spine on the x axis' origin line, halves reach -x and +x; plus one loose leaf
    for n, sg in (('bookL', -1), ('bookR', 1)):
        with Made() as t:
            box('c', sg * .175, O + .004, 0, .35, .007, .46, CV, .002); box('p', sg * .165, O + .030, 0, .32, .044, .43, ED, .004)
            a, b = sorted((sg * .005, sg * .322)); quad('pg', [(a, O + .0525, .213), (b, O + .0525, .213), (b, O + .0525, -.213), (a, O + .0525, -.213)], PG, nx=10, fn=lambda u, v, p: p + Vector((0, 0, .010 * math.sin(math.pi * (u if sg > 0 else 1 - u)) ** .6)))
        out[n] = t.objs
    with Made() as t: quad('lf', [(0, O, .213), (.317, O, .213), (.317, O, -.213), (0, O, -.213)], tinted(PG, (1, 1, 1)), nx=10); t2 = None
    out['leaf'] = t.objs
    return out
LOW = .25
