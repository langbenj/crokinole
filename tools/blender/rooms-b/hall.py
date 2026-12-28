"""Community hall on tournament day. -z = stage, trophies, referee's table. +z = coffee urn, door, notice board."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props import *
X, ZB, ZF, H = 5.4, -8.2, 6.4, 2.85   # half width, stage end, door end, ceiling
TABLES = [(-2.55, -2.9, 90), (2.75, -4.5, 90), (2.5, 3.0, 90), (-3.7, .3, 0)]
URN = (-1.95, 3.55)


def materials():
    g = globals()
    p = shrink(art('lino'), 'lino', (1024, 1024)); n, o = bumps(p, 'lino', 1.0, (.24, .42)); g['LINO'] = mat('lino', (.92, .87, .78), img=p, nrm=n, orm=o, scale=1.83, nstr=.5)
    p = shrink(art('panel'), 'panel', (1024, 1024)); n, o = bumps(p, 'panel', 3, (.32, .5)); g['PANEL'] = mat('panel', (1.25, 1.1, 1.0), img=p, nrm=n, orm=o, scale=1.9)
    w = 512; y, x = np.mgrid[0:w, 0:w] / w; row = (y * 4).astype(int) % 2; bx = (x * 2 + row * .5) % 1; by = (y * 4) % 1
    j = np.minimum(np.minimum(bx, 1 - bx) * 2, np.minimum(by, 1 - by)); hgt = np.clip(j / .035, 0, 1) + .10 * fbm(w, w, 32, 4, 5)
    c = (.93 + .07 * np.clip(j / .02, 0, 1)) * (.93 + .07 * fbm(w, w, 4, 5, 6)); g['BLOCK'] = mat('block', (.80, .74, .61), img=save_tex('block.jpg', np.repeat(c[..., None], 3, 2)), nrm=save_tex('block_n.png', normal_from(hgt, 2.2)), rough=.55, scale=.8)
    r = np.random.default_rng(3); hgt = np.ones((w, w)); gy, gx = np.mgrid[0:w, 0:w]
    sp = (r.random((w, w)) > .985).astype(float); sp = np.maximum.reduce([np.roll(np.roll(sp, i, 0), k, 1) for i in (0, 1) for k in (0, 1)])
    e = np.minimum(np.minimum(gx, w - gx), np.minimum(gy, w - gy)); c = np.where(e < 9, .97, .86 * (1 - .35 * sp) * (.95 + .05 * fbm(w, w, 6, 3, 9))); c = np.where((e >= 9) & (e < 13), .55, c)
    g['TILE'] = mat('ceiltile', (.86, .84, .78), img=save_tex('ctile.jpg', np.repeat(c[..., None], 3, 2)), rough=.9, scale=.6)
    g['TUBE'] = mat('fluoro', (1, 1, 1), emit=(1, .96, .88), estr=7)
    g['DAY'] = mat('daywin', (.8, .85, .9), emit=(.78, .89, 1), estr=4.5)
    g['WHITE'] = mat('white', (.72, .70, .65), .5); g['TRIMW'] = mat('trimwood', (.55, .33, .18), fit='wall.oak', scale=.8)
    g['DOORW'] = mat('doorwood', (.98, .55, .26), fit='wall.oak', scale=.9)
    g['OAK'] = mat('stagefloor', (.95, .75, .55), fit='floor.oak', scale=1.6)
    w = 256; q = np.array([.36, .33, .28]) * (.9 + .2 * fbm(w, w, 6, 5, 2))[..., None]; ch = fbm(w, w, 40, 4, 11) > .90; q[ch] = q[ch] * .55; q *= (.9 + .1 * (fbm(w, w, 60, 2, 8) > .3))[..., None]
    g['PAINT'] = mat('chairpaint', (1.8, 1.7, 1.5), img=save_tex('chpaint.jpg', q), rough=.38, metal=.0, scale=.5)
    g['RUB'] = mat('rubber', (.02, .02, .02), .8); g['BLACK'] = mat('blackmetal', (.035, .035, .035), .4, .6)
    g['CHROME'] = mat('chrome', (.72, .72, .72), .16, 1.); g['STEEL'] = mat('steel', (.62, .62, .62), .28, 1.)
    g['LAM'] = mat('laminate', (.62, .44, .33), fit='wall.walnut', scale=.9, nstr=.3)
    g['PLASTIC'] = mat('plastictable', (.70, .67, .60), .5)
    g['GOLD'] = mat('gold', (.83, .56, .20), .22, 1.); g['MARBLE'] = mat('marble', (.10, .09, .09), .15); g['FELT'] = mat('felt', (.06, .16, .10), .95)
    g['VELVET'] = mat('velvet', (.40, .27, .27), fit='fabric.velvet', scale=.6); g['LINEN'] = cloth('tablecloth', (.72, .70, .66))
    g['MAPLE'] = mat('maple', (1.25, .95, .60), fit='floor.oak', scale=.8); g['RIM'] = mat('rim', (.60, .42, .32), fit='wall.walnut', scale=.6); g['LINE'] = mat('line', (.02, .02, .02), .6)
    g['DL'] = mat('disclight', (.75, .58, .36), .45); g['DD'] = mat('discdark', (.03, .028, .026), .4)
    g['PAPER'] = mat('papercup', (.80, .78, .72), .7); g['COFFEE'] = mat('coffee', (.05, .02, .01), .1)
    g['CORK'] = mat('cork', (1.1, .75, .48), fit='floor.terrazzo', scale=.5); g['REDP'] = mat('redp', (.50, .035, .025), .3); g['BLUEP'] = mat('bluep', (.05, .12, .30), .5)
    g['CARD'] = mat('cardbox', (.45, .32, .20), .85); g['PRINT'] = mat('prints', img=shrink(art('prints'), 'prints', (768, 768)), rough=.4)


def panelwall(x0, x1, z, facing, h0=0, h1=H):
    a, b = (x0, x1) if facing > 0 else (x1, x0); w = abs(x1 - x0)
    quad('pw', [(a, h0, z), (b, h0, z), (b, h1, z), (a, h1, z)], PANEL, uv=((0, h0 / 1.9), (w / 1.9, h0 / 1.9), (w / 1.9, h1 / 1.9), (0, h1 / 1.9)), nx=1, ny=1)


def urn(x, h, z):
    lathe('urn', x, h, z, [(0, .0), (.14, 0), (.145, .02), (.125, .035), (.125, .05), (.135, .06), (.137, .40), (.142, .405), (.142, .42), (.12, .45), (.05, .47), (0, .472)], STEEL, 32, cap=False)
    lathe('knob', x, h + .47, z, [(.012, 0), (.012, .015), (.024, .025), (.018, .045), (0, .048)], RUB, 14, cap=False); tube('tap', bent([(x, h + .10, z - .13), (x, h + .10, z - .19), (x, h + .065, z - .19)], .015), .011, CHROME, 8)
    for s in (-1, 1): tube('uh', bent([(x + .135 * s, h + .30, z), (x + .19 * s, h + .30, z), (x + .19 * s, h + .36, z), (x + .135 * s, h + .36, z)], .02), .008, RUB, 6)
    box('sight', x, h + .25, z - .139, .014, .2, .008, COFFEE, .002)


def cup(x, h, z, full=False):
    lathe('cup', x, h, z, [(.026, 0), (.037, .092), (.0395, .094), (.0385, .097), (.0355, .094), (.025, .004), (0, .004)], PAPER, 16, cap=False)
    if full: lathe('cf', x, h, z, [(.035, .078), (0, .078)], COFFEE, 14, cap=False)


def trophy(x, h, z, s=1., kind=0):
    lathe('tb', x, h, z, [(.055 * s, 0), (.055 * s, .05 * s), (.045 * s, .055 * s)], MARBLE, 4 if kind == 2 else 24)
    if kind == 0:
        lathe('tc', x, h + .055 * s, z, [(.03 * s, 0), (.012 * s, .02 * s), (.009 * s, .07 * s), (.018 * s, .08 * s), (.009 * s, .09 * s), (.035 * s, .11 * s), (.062 * s, .16 * s), (.07 * s, .23 * s), (.074 * s, .235 * s), (.066 * s, .23 * s), (.05 * s, .15 * s), (0, .12 * s)], GOLD, 24, cap=False)
        for q in (-1, 1): tube('th', bent([(x + .06 * s * q, h + .27 * s, z), (x + .11 * s * q, h + .28 * s, z), (x + .11 * s * q, h + .2 * s, z), (x + .05 * s * q, h + .19 * s, z)], .03 * s, 5), .005 * s, GOLD, 6)
    else:
        for i in range(3):
            a = i * 2.094; cyl('col', x + .03 * s * math.cos(a), h + .055 * s, z + .03 * s * math.sin(a), .007 * s, .16 * s, GOLD, 10)
        cyl('deck', x, h + .215 * s, z, .045 * s, .015 * s, MARBLE, 20); lathe('disc', x, h + .23 * s, z, [(.0, 0), (.012 * s, 0), (.012 * s, .02 * s), (.05 * s, .06 * s), (.045 * s, .09 * s), (0, .1 * s)], GOLD, 20, cap=False)


def main_table():
    box('top', 0, .728, 0, 1.22, .024, 1.12, LAM, .004, lm=2.4)
    for s in (-1, 1):
        box('edge', 0, .725, s * .562, 1.234, .034, .008, CHROME, .003); box('edge', s * .612, .725, 0, .008, .034, 1.13, CHROME, .003); box('apron', 0, .69, s * .5, 1.1, .045, .018, BLACK, .002)
        for q in (-1, 1): tube('leg', bent([(s * .5, .70, q * .46), (s * .5, .06, q * .44), (s * .5, .015, q * .50)], .03), .014, BLACK, 8)
        tube('x', [(s * .5, .3, -.44), (s * .5, .3, .44)], .011, BLACK, 6)


def build():
    reset(); materials()
    quad('floor', [(-X, 0, ZF), (X, 0, ZF), (X, 0, ZB), (-X, 0, ZB)], LINO, uv=((0, 0), (2 * X / 1.83, 0), (2 * X / 1.83, (ZF - ZB) / 1.83), (0, (ZF - ZB) / 1.83)))
    quad('ceil', [(-X, H, ZB), (X, H, ZB), (X, H, ZF), (-X, H, ZF)], TILE, uv=((0, 0), (2 * X / .6, 0), (2 * X / .6, (ZF - ZB) / .6), (0, (ZF - ZB) / .6)), lm=.6)
    for s in (-1, 1):  # block walls, windows high on the left
        a, b = (ZF, ZB) if s < 0 else (ZB, ZF); q = 1 / .8
        def wall(z0, z1, h0, h1): quad('bw', [(s * X, h0, z0), (s * X, h0, z1), (s * X, h1, z1), (s * X, h1, z0)], BLOCK, uv=((z0 * q, h0 * q), (z1 * q, h0 * q), (z1 * q, h1 * q), (z0 * q, h1 * q)))
        if s < 0:
            wall(a, b, 0, 1.75); wall(a, b, 2.55, H); zs = [(4.6, 3.2), (1.6, .2), (-1.6, -3.0), (-4.4, -5.8)]; p = a
            for z0, z1 in zs:
                wall(p, z0, 1.75, 2.55); p = z1
                quad('win', [(-X - .12, 1.75, z0), (-X - .12, 1.75, z1), (-X - .12, 2.55, z1), (-X - .12, 2.55, z0)], DAY, lm=.3); c = (z0 + z1) / 2
                box('ws', -X - .02, 1.735, c, .26, .03, z0 - z1 + .04, WHITE, .004)
                for z in (z0 - .02, c, z1 + .02): box('wm', -X - .08, 2.15, z, .05, .8, .045, WHITE, .004)
                for h in (1.775, 2.53): box('wm', -X - .08, h, c, .05, .045, z0 - z1, WHITE, .004)
                box('wtop', -X - .06, 2.56, c, .13, .02, z0 - z1, WHITE, 0)
            wall(p, b, 1.75, 2.55)
        else: wall(a, b, 0, H)
        box('rail', s * (X - .012), .92, (ZF + ZB) / 2, .024, .14, ZF - ZB, TRIMW, .005); box('base', s * (X - .008), .05, (ZF + ZB) / 2, .016, .1, ZF - ZB, RUB, .003)
    panelwall(-X, X, ZF, -1)
    # stage: panelled front at z -6, wings, back wall, velvet curtains
    zs = -5.9; panelwall(-X, X, zs, 1, 0, .8); box('nose', 0, .8, zs + .01, 2 * X, .05, .07, TRIMW, .008)
    quad('sf', [(-X, .82, zs), (X, .82, zs), (X, .82, ZB), (-X, .82, ZB)], OAK, uv=((0, 0), (6.7, 0), (6.7, 1.4), (0, 1.4))); panelwall(-X, X, ZB, 1, .8, H)
    panelwall(-X, -3.7, zs, 1, .8, H); panelwall(3.7, X, zs, 1, .8, H)
    for s in (-1, 1):
        x0, x1 = sorted((s * 3.72, s * 2.55)); quad('cur', [(x0, .84, zs - .15), (x1, .84, zs - .15), (x1, H, zs - .15), (x0, H, zs - .15)], VELVET, nx=72, ny=5, uv=((0, 0), (3, 0), (3, 3.3), (0, 3.3)), fn=lambda u, v, p: p + Vector((0, .055 * math.sin(u * 50) * (1 - .3 * v) + .02 * math.sin(u * 21), 0)))
    quad('val', [(-3.7, 2.45, zs - .1), (3.7, 2.45, zs - .1), (3.7, H, zs - .1), (-3.7, H, zs - .1)], VELVET, nx=160, ny=3, uv=((0, 0), (12, 0), (12, .7), (0, .7)), fn=lambda u, v, p: p + Vector((0, .04 * math.sin(u * 210) * (1 - v * .7), -.05 * abs(math.sin(u * 25)) * (1 - v))))
    box('ped', 1.6, 1.30, zs - 1.2, .55, .9, .4, TRIMW, .01); [box('amp', -1.7 + .62 * i, 1.12, ZB + .5, .55, .6, .32, BLACK, .015, 3) for i in range(2)]; fit('table.side-tall', .3, .82, ZB + .9, 0, 1, lm=.4, lite=True)
    for i in range(5): box('step', -3.0, .08 + .16 * i, zs + 1.05 - .22 * i, .9, .16, .26, TRIMW, .006)
    # lights: recessed troffers
    for z in (-4.8, -1.2, 2.4, 5.2):
        for x in (-3.3, 0, 3.3):
            box('tf', x, H - .012, z, 1.24, .025, .62, WHITE, .006, lm=.4); quad('tl', [(x - .57, H - .027, z - .26), (x + .57, H - .027, z - .26), (x + .57, H - .027, z + .26), (x - .57, H - .027, z + .26)], TUBE, lm=.2)
    # main table, chairs, side tables with games
    ch = folding_chair(PAINT, RUB)
    with Made() as near: main_table(); dupgroup(ch, 0, 0, .85); dupgroup(ch, 0, 0, -.85, 180)
    for o in near.objs: o['near'] = 1
    dupgroup(ch, 1.3, 0, 1.35, -35)
    for i, (x, z, ry) in enumerate(TABLES):
        tb = folding_table(LAM if i % 2 == 0 else PLASTIC, CHROME if i % 2 == 0 else PLASTIC, BLACK, 1.5, .8); group(tb, x, 0, z, 0); board_prop(MAPLE, RIM, LINE, x, .742, z, (DL, DD), i)
        a = 1.0 if ry == 90 else .72
        for s in (-1, 1):
            if ry == 90: dupgroup(ch, x + s * a, 0, z + .03 * s, 90 * s)
            else: dupgroup(ch, x, 0, z + s * .78, 0 if s > 0 else 180)
    # trophies on a cloth-covered table before the stage
    tx, tz = .55, zs + .55
    quad('cloth', [(tx - .95, .745, tz + .36), (tx + .95, .745, tz + .36), (tx + .95, .745, tz - .36), (tx - .95, .745, tz - .36)], FELT, uv=((0, 0), (3, 0), (3, 1), (0, 1)))
    for c, w in ((((tx - .95, .12, tz + .39), (tx + .95, .12, tz + .39), (tx + .95, .745, tz + .36), (tx - .95, .745, tz + .36)), 1), (((tx + .98, .12, tz + .36), (tx + .98, .12, tz - .36), (tx + .95, .745, tz - .36), (tx + .95, .745, tz + .36)), 0), (((tx - .98, .12, tz - .36), (tx - .98, .12, tz + .36), (tx - .95, .745, tz + .36), (tx - .95, .745, tz - .36)), 0)):
        quad('skirt', c, FELT, nx=60 if w else 20, ny=4, fn=lambda u, v, p, w=w: p + Vector((0, -.03 * (1 - v) * math.sin(u * 55), 0) if w else (.02 * (1 - v) * math.sin(u * 25), 0, 0)))
    for x, s, k in ((-.6, 1.15, 1), (0, 2.0, 0), (.32, 1.5, 0), (.62, 1.2, 1)): trophy(tx + x, .746, tz, s, k)
    # coffee: table along the +z end with urn, cups, tin, napkins
    ux, uz = URN; group(folding_table(PLASTIC, PLASTIC, BLACK, 1.83, .76), ux, 0, uz + .2); urn(ux + .35, .742, uz + .15)
    for i, n in enumerate((7, 5, 3)):
        for k in range(n): cup(ux - .05 - .09 * i, .742 + .017 * k, uz + .3)
    lathe('tin', ux - .62, .742, uz + .35, [(.05, 0), (.05, .13), (.052, .132), (.052, .15), (0, .15)], BLUEP, 24, cap=False); box('naps', ux - .75, .765, uz + .1, .13, .05, .13, WHITE, .004); box('biscuit', ux + .75, .772, uz + .25, .3, .06, .2, CARD, .006)
    box('drip', ux + .35, .746, uz - .06, .2, .008, .14, STEEL, .003); lathe('bin', ux - 1.2, 0, uz + .3, [(.15, 0), (.19, .5), (.2, .51), (.19, .515), (.18, .5), (.14, .02), (0, .02)], RUB, 24, cap=False)
    # door end: double doors, notice board, extinguisher, clock, stacked chairs, radiator, frames
    zd = ZF - .02
    for s in (-1, 1):
        box('door', 2.4 + s * .46, 1.02, zd, .9, 2.04, .045, DOORW, .006, uvrot=True); box('dw', 2.4 + s * .46, 1.5, zd - .02, .2, .6, .02, DAY, .004); box('bar', 2.4 + s * .46, 1.0, zd - .06, .7, .035, .035, STEEL, .008)
    for x in (1.44, 3.36): box('df', x, 1.05, zd, .08, 2.12, .1, TRIMW, .006, uvrot=True)
    box('df', 2.4, 2.12, zd, 2.0, .08, .1, TRIMW, .006); quad('cork', [(-.2, 1.15, zd - .02), (-1.9, 1.15, zd - .02), (-1.9, 2.05, zd - .02), (-.2, 2.05, zd - .02)], CORK, uv=((0, 0), (2, 0), (2, 1), (0, 1)))
    for a, b, c, d in ((-1.05, 1.13, 1.78, .05), (-1.05, 2.07, 1.78, .05)): box('cf', a, b, zd - .02, c, d, .03, TRIMW, .004)
    for x in (-.17, -1.93): box('cf', x, 1.6, zd - .02, .05, .98, .03, TRIMW, .004)
    r = random.Random(5); pc = [WHITE, mat('py', (.75, .66, .28), .8), mat('pb', (.35, .52, .66), .8), mat('pp', (.72, .42, .38), .8), mat('pg', (.42, .60, .40), .8)]
    for i in range(13): box('note', -.4 - (i % 7) * .22 + r.uniform(-.03, .03), 1.38 + (i // 7) * .38 + r.uniform(-.04, .04), zd - .025, r.choice((.15, .21)), r.choice((.2, .28)), .001, pc[i % 5], 0, rot=(0, r.uniform(-5, 5), 0))
    lathe('ext', 3.75, .75, ZF - .14, [(0, 0), (.075, 0), (.08, .02), (.08, .4), (.05, .46), (.025, .48), (.025, .53), (0, .53)], REDP, 24, cap=False); tube('hose', bent([(3.75, 1.26, ZF - .16), (3.88, 1.24, ZF - .16), (3.86, .95, ZF - .16)], .05), .01, RUB, 6)
    lathe('clock', .7, 2.25, ZF - .03, [(0, 0), (.17, 0), (.17, .03), (.155, .035), (.15, .025), (0, .025)], WHITE, 36, cap=False, rot=(90, 0, 0)); box('hand', .7, 2.30, ZF - .062, .01, .1, .003, RUB, 0); box('hand', .73, 2.25, ZF - .062, .08, .008, .003, RUB, 0)
    for i in range(7):  # stack of folded chairs against the right wall
        o = dupgroup(ch, 0, 0, 0)
        for k in o: k.data.transform(Matrix.Identity(4))
        M = Matrix.Translation(V(X - .5 + .0, .0, 4.2 + i * .075)) @ Matrix.Rotation(math.radians(8), 4, 'X') @ Matrix.Diagonal((1, .16, 1, 1)) @ Matrix.Translation(-V(0, 0, 0)); bpy.context.view_layer.update()
        for k in o: k.matrix_world = M @ k.matrix_world
    for i in range(14): box('rad', -X + .09, .38, 2.0 + i * .062, .11, .55, .045, WHITE, .012, 3)
    for i in range(4): frame(X - .03, 1.65, -3.6 + i * .95, .36, .36, TRIMW, PRINT, 90, uv=[(u * .5 + .5 * (i % 2), v * .5 + .5 * (i // 2)) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))])
    for x, h, z, w in ((4.6, .2, 2.0, .5), (4.7, .58, 2.05, .42), (4.55, .16, 1.4, .42)): box('cb', x, h, z, w, .38 if h > .18 else .3, .42, CARD, .006, rot=(0, 0, r.uniform(-12, 12)))
    for o in ch: bpy.data.objects.remove(o)


KEY = dict(x=.35, h=2.80, z=.12, candela=9, color=(1, .955, .87), angle=.62)


def lights():
    sc = bpy.context.scene; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.02, .02, .02, 1)
    for z in (-4.8, -1.2, 2.4, 5.2):
        for x in (-3.3, 0, 3.3): area('tl', x, H - .04, z, 1.1, .5, 34, (1, .955, .87))
    area('stage', 0, H - .1, -7, 4, .4, 30, (1, .85, .65))
    for z in (3.9, .9, -2.3, -5.1): area('day', -X - .05, 2.15, z, 1.3, .75, 30, (.75, .87, 1), look=(1, -.35, 0))
    return spot('key', KEY['x'], KEY['h'], KEY['z'], KEY['candela'], KEY['color'], angle=KEY['angle'], r=.16)


PROBES = {'ref': (-1.6, .8, -2.9), 'far': (2.75, 1.0, -4.5), 'urn': (-1.7, 1.1, 2.9), 'near': (2.5, 1.0, 3.0), 'banner': (0, 1.9, -5.2)}
PEOPLE = [(-1.05, 0, 3.05), (-2.35, 0, 3.0), (-3.55, 0, -2.9), (-1.55, 0, -2.9), (1.5, 0, 3.0), (3.5, 0, 3.0)]
LOW = .55


def props():
    """Moving pieces, each round its own pivot at y = 0 in the file."""
    reset(); materials(); O = -FLOOR; out = {}
    with Made() as t: cup(0, O, 0)
    out['cup'] = t.objs
    with Made() as t: lathe('cf', 0, O, 0, [(.035, 0), (0, 0)], COFFEE, 16, cap=False)
    out['coffee'] = t.objs
    with Made() as t: box('card', 0, O, .075, .10, .002, .15, WHITE, 0)
    out['card'] = t.objs
    with Made() as t: trophy(0, O, 0, 1.3, 0)
    out['trophy'] = t.objs
    with Made() as t: box('lever', 0, O + .02, 0, .016, .05, .016, REDP, .004)
    out['lever'] = t.objs
    return out
