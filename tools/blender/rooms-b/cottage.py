"""Screened porch of a lakeside cottage, golden hour. -z = the lake, +z = cottage wall and pines."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props import *
SUN = (-.867, .30, -.498); X, Z = 2.7, 2.3


def materials():
    g = globals()
    g['POST'] = mat('post', (.84, .70, .57), fit='wall.oak', scale=.9, nstr=1.4)
    try:
        p = shrink(art('barnwood'), 'barn', (1024, 1024)); n, o = bumps(p, 'barn', 3.5, (.6, .9)); g['BOARDW'] = mat('kneewall', (1, .93, .84), img=p, nrm=n, orm=o, scale=1.1)
    except FileNotFoundError: g['BOARDW'] = mat('kneewall', (.60, .42, .30), fit='wall.oak', scale=.8, nstr=1.6)
    g['DECKB'] = mat('deckboard', (1.05, .92, .78), fit='wall.oak', scale=.9, nstr=1.6)
    g['CEDAR'] = mat('cedar', (1.1, .76, .52), fit='wall.oak', scale=.62, nstr=1.8)
    g['CEDARL'] = mat('cedarlight', (1.15, .80, .52), fit='wall.oak', scale=.7)
    g['CHAIR'] = mat('chairwood', (.95, .60, .38), fit='wall.oak', scale=.7)
    g['SIDING'] = mat('siding', (.34, .42, .34), fit='wall.oak', scale=1., nstr=1.5)
    g['TRIM'] = mat('trim', (.36, .34, .27), .6)
    g['IRON'] = mat('iron', (.03, .03, .032), .45, .8)
    g['ROPE'] = mat('rope', (.55, .44, .28), .95)
    g['LAMPGLASS'] = mat('lampglass', (1, .93, .8), .08, alpha=.22, double=True)
    g['FLAME'] = mat('flame', (1, .6, .2), emit=(1, .55, .18), estr=30)
    g['GLASS'] = mat('glass', (.5, .55, .55), .04, alpha=.14, double=True)
    g['TEA'] = mat('tea', (.17, .055, .012), .08)
    g['ICE'] = mat('ice', (.95, .95, .95), .15, alpha=.35)
    g['RED'] = mat('red', (.26, .035, .025), .5)
    g['CREAM'] = mat('cream', (.78, .72, .60), .35)
    g['WALLIN'] = mat('wallin', (.72, .55, .36), fit='wall.plaster-clay', scale=1.5)
    g['SHADE'] = mat('shade', (1, .85, .6), .8, emit=(1, .66, .32), estr=1.1, double=True)
    g['CURTAIN'] = cloth('curtain', (.86, .78, .62))
    g['CUSHION'] = cloth('cushion', (.50, .12, .08))
    g['BARK'] = mat('bark', (.42, .31, .22), fit='wall.oak', scale=.3, nstr=2.5)
    g['CUT'] = mat('cutwood', (.68, .48, .28), .8)
    g['BOOT'] = mat('boot', (.06, .09, .04), .35)
    g['TACK'] = mat('tackle', (.08, .18, .16), .4)
    n = 64; a = np.zeros((n, n, 4)); a[..., :3] = .16; wire = np.arange(n) % 8 < 2; a[..., 3] = np.where(wire[:, None] | wire[None], .55, .02)
    g['SCREEN'] = mat('screen', img=save_tex('screen.png', a), alpha=True, rough=.6, double=True)
    w = h = 512; s = np.zeros((h, w, 3), np.float32); cols = np.array([[.42, .10, .08], [.70, .62, .48], [.14, .20, .28], [.55, .36, .16], [.25, .30, .18], [.75, .70, .60]])
    r = np.random.default_rng(4); y = 0
    while y < h: k = int(r.integers(8, 34)); s[y:y + k] = cols[r.integers(0, 6)] * r.uniform(.85, 1.1); y += k
    s *= (.72 + .4 * fbm(w, h, 32, 3, 3, ax=.5, ay=2))[..., None] * (.85 + .15 * np.sin(np.arange(h) * 2 * np.pi / 8))[:, None, None]
    g['RUG'] = mat('rug', img=save_tex('rug.jpg', s), rough=.95)


def knee(x0, x1, z, side=1):
    """Vertical-board wall, .78 high. side = +1 when the inside is at +z."""
    x = x0; w = .118
    while x < x1 - .01:
        ww = min(w, x1 - x); box('vb', x + ww / 2, .39, z, ww - .0015, .77, .022, BOARDW, .004, uvrot=True); x += ww
    box('bk', (x0 + x1) / 2, .39, z - .02 * side, x1 - x0, .77, .012, BOARDW, 0, uvrot=True, lm=.5)
    box('cap', (x0 + x1) / 2, .795, z + .02 * side, x1 - x0, .036, .15, POST, .006, uvrot=True)
    box('base', (x0 + x1) / 2, .05, z + .02 * side, x1 - x0, .1, .02, POST, .004, uvrot=True)


def screen(x0, x1, h0, h1, z):
    quad('screen', [(x0, h0, z), (x1, h0, z), (x1, h1, z), (x0, h1, z)], SCREEN, uv=((0, 0), ((x1 - x0) / .02, 0), ((x1 - x0) / .02, (h1 - h0) / .02), (0, (h1 - h0) / .02)), lm=.3)


def bays(z, side, posts, spans, ends=None):
    """A run of posts with knee walls and screens between them."""
    for x in posts: box('post', x, 1.15, z, .1, 2.3, .1, POST, .006, uvrot=True)
    for a, b in spans:
        knee(a + .05, b - .05, z, side); screen(a + .05, b - .05, .81, 2.2, z - .02 * side)
        for x in (a + .062, b - .062): box('st', x, 1.5, z - .02 * side, .025, 1.38, .02, POST, .003, uvrot=True)
        box('mid', (a + b) / 2, 2.18, z, b - a - .1, .06, .05, POST, .004, uvrot=True)
    a, b = ends or (posts[0], posts[-1]); box('head', (a + b) / 2, 2.29, z, b - a + .1, .16, .11, POST, .006, uvrot=True)


def door(x, z, ry):
    """Screen door .84 wide, hinged at x (left as seen from inside)."""
    with Made() as t:
        w = .84
        for a in (.045, w - .045): box('stile', a, 1.05, 0, .09, 2.04, .034, POST, .005, uvrot=True)
        for h, hh in ((.12, .2), (.66, .11), (2.02, .1)): box('rail', w / 2, h, 0, w - .18, hh, .034, POST, .005, uvrot=True)
        screen(.09, w - .09,   .22, .61, -.004); screen(.09, w - .09, .71, 1.98, -.004)
        tube('pull', bent([(w - .06, 1.0, .02), (w - .06, 1.0, .06), (w - .06, 1.12, .06), (w - .06, 1.12, .02)], .02), .006, IRON, 6)
    group(t.objs, x, 0, z, ry)


def table():
    n = 7; d = 1.12; w = 1.2
    for i in range(n):
        z = -d / 2 + d / n * (i + .5)
        box('plank', rnd.uniform(-.004, .004), .723, z, w - (.10 if i in (0, n - 1) else 0), .034, d / n - .006, CEDAR, .005, 3, rot=(rnd.uniform(-.15, .15), 0, rnd.uniform(-.1, .1)), lm=2.2, uvrot=True)
        for x in (-.42, .42): cyl('screw', x, .7398, z, .0045, .0008, IRON, 8)
    for x in (-.42, .42):
        box('batten', x, .69, 0, .09, .035, d - .12, CEDAR, .004, uvrot=True)
        for s in (-1, 1): beam('leg', (x, 0, s * .46), (x, .68, s * .22), .035, .09, CEDAR, .005)
        box('low', x + .036, .32, 0, .034, .09, .76, CEDAR, .005, uvrot=True)
    box('stretch', 0, .32, 0, .8, .08, .034, CEDAR, .005, uvrot=True)


def lantern(x, h, z):
    lathe('lb', x, h, z, [(0, 0), (.068, 0), (.072, .006), (.072, .045), (.05, .06), (.034, .066), (.034, .08), (0, .08)], RED, 24, cap=False)
    lathe('lg', x, h, z, [(.034, .08), (.05, .11), (.052, .15), (.036, .205)], LAMPGLASS, 24, cap=False)
    lathe('lt', x, h, z, [(.036, .205), (.045, .21), (.045, .222), (.028, .235), (.028, .26), (.036, .264), (.03, .275), (0, .28)], RED, 24, cap=False)
    lathe('fl', x, h, z, [(0, .1), (.008, .11), (.007, .125), (0, .15)], FLAME, 10, cap=False)
    for s in (-1, 1): tube('ls', bent([(x + .066 * s, h + .05, z), (x + .074 * s, h + .09, z), (x + .072 * s, h + .2, z), (x + .04 * s, h + .225, z)], .02), .004, RED, 6)
    tube('lh', [(x + .075 * math.cos(a), h + .2 + .13 * math.sin(a), z) for a in [i * math.pi / 14 for i in range(15)]], .002, IRON, 5)


def paddle(x, h, z, lean):
    with Made() as t:
        cyl('sh', 0, 0, 0, .0145, 1.12, CEDARL, 12); tube('gr', [(-.055, 1.12, 0), (.055, 1.12, 0)], .014, CEDARL, 8)

        def bl(u, v, p): k = math.sin(math.pi * (.10 + .80 * (1 - v) ** .8)) ** .7; return Vector((p.x * (k if v < .97 else .2), p.y, p.z))
        quad('bl', [(-.08, -.5, 0), (.08, -.5, 0), (.08, .03, 0), (-.08, .03, 0)], CEDARL, nx=8, ny=14, uv=((0, 0), (.2, 0), (.2, .8), (0, .8)), fn=bl).modifiers.new('s', 'SOLIDIFY').thickness = .012
    bpy.context.view_layer.update(); M = Matrix.Translation(V(x, h, z)) @ Matrix.Rotation(math.radians(lean), 4, 'Y') @ Matrix.Translation(-V(0, 0, 0))
    for o in t.objs: o.matrix_world = M @ o.matrix_world


def build():
    reset(); materials()
    pl = .14
    for i in range(int(2 * Z / pl) + 1):
        z = -Z + pl * (i + .5); x = -X - rnd.random() * 1.5
        while x < X:
            L = 2.6 + rnd.random(); a0 = max(x, -X); b0 = min(x + L, X)
            if b0 - a0 > .03: box('fl', (a0 + b0) / 2, -.014 + rnd.uniform(-.0012, .0012), z, b0 - a0 - .003, .028, pl - .005, DECKB, .003, uvrot=True, lm=.9)
            x += L
    box('sub', 0, -.06, 0, 2 * X, .02, 2 * Z, IRON, 0, lm=.1)
    bays(-Z, 1, [-X, -1.86, -.92, .62, 1.62, X], [(-X, -1.86), (-.92, .62), (.62, 1.62), (1.62, X)]); door(-1.81, -Z, 0)
    # +z: cottage wall on the viewer's right (x < -.45), screens on the left
    bays(Z, -1, [-.45, .62, 1.62, X], [(-.45, .62), (.62, 1.62), (1.62, X)], (-X, X))
    h = 0
    while h < 2.25:  # lapped siding with a window opening
        for a0, b0 in (((-X, -.5),) if h + .15 < .92 or h > 1.97 else ((-X, -2.02), (-.88, -.5))): box('lap', (a0 + b0) / 2, h + .078, Z - .01, b0 - a0, .165, .016, SIDING, .003, rot=(-3.5, 0, 0), uvrot=True)
        h += .15
    for x in (-1.98, -.92): box('wt', x, 1.45, Z - .035, .09, 1.18, .035, TRIM, .004)
    box('wt', -1.45, 2.03, Z - .035, 1.16, .1, .04, TRIM, .004); box('ws', -1.45, .9, Z - .05, 1.2, .045, .1, TRIM, .006)
    for x in (-1.93, -.97, -1.45): box('sash', x, 1.45, Z - .012, .035, 1.06, .03, TRIM, .003)
    for k in (.955, 1.45, 1.955): box('sash', -1.45, k, Z - .012, .96, .04, .03, TRIM, .003)
    quad('wglass', [(-.97, .95, Z - .004), (-1.93, .95, Z - .004), (-1.93, 1.95, Z - .004), (-.97, 1.95, Z - .004)], GLASS)
    # the room behind the window (the raccoon joke plays here)
    for c in (((-.52, .3, Z + 1.4), (-2.6, .3, Z + 1.4), (-2.6, 2.4, Z + 1.4), (-.52, 2.4, Z + 1.4)), ((-2.6, .3, Z + 1.4), (-2.6, .3, Z), (-2.6, 2.4, Z), (-2.6, 2.4, Z + 1.4)), ((-.52, .3, Z), (-.52, .3, Z + 1.4), (-.52, 2.4, Z + 1.4), (-.52, 2.4, Z)), ((-.52, 2.3, Z), (-.52, 2.3, Z + 1.4), (-2.6, 2.3, Z + 1.4), (-2.6, 2.3, Z))):
        quad('in', c, WALLIN, uv=((0, 0), (1.4, 0), (1.4, 1.4), (0, 1.4)), lm=.4)
    for i in range(16): box('lap2', -.47, .078 + .15 * i, Z + .75, .016, .165, 1.5, SIDING, .003, rot=(0, 3.5, 0), uvrot=True, lm=.6)
    for sx in (-1, 1):
        c = -1.45 + sx * .4
        quad('curt', [(c + .13, .93, Z + .07), (c - .13, .93, Z + .07), (c - .13, 1.98, Z + .07), (c + .13, 1.98, Z + .07)], CURTAIN, nx=40, ny=6, uv=((0, 0), (1.6, 0), (1.6, 3), (0, 3)),
             fn=lambda u, v, p, sx=sx: p + Vector((sx * .05 * (1 - v), .018 * math.sin(u * 38 + v * 1.5) * (1.1 - .5 * v), 0)))
    box('sill', -1.45, .93, Z + .09, 1.0, .03, .16, TRIM, .004)
    lathe('ls', -1.42, 1.27, Z + 1., [(.17, 0), (.10, .2)], SHADE, 24, cap=False); lathe('lb', -1.42, .95, Z + 1., [(.07, 0), (.03, .05), (.05, .15), (.015, .25), (.015, .32)], RED, 16)
    fit('shelf.display-oak', -1.0, 0, Z + 1.2, 180, 1, lm=.4, lite=True); fit('decor.books', -1.05, 1.58, Z + 1.2, 180, .9, lm=.3, lite=True, dec=.15)
    for s in (-1, 1):
        with Made() as t: bays(0, 1, [-.85, .75], [(-Z, -.85), (-.85, .75), (.75, Z)], (-Z, Z))
        group(t.objs, s * X, 0, 0, -90 * s)
    for i in range(24): box('cb', 0, 2.52, -Z - .3 + .22 * (i + .5), 2 * X + .6, .02, .214, POST, .003, uvrot=True, lm=.5)
    for i in range(7): box('raft', -X + i * .9, 2.44, 0, .05, .14, 2 * Z + .5, POST, .004, uvrot=True, lm=.6)
    # outside deck and rail on the lake side, chopping block in the yard
    for i in range(12): box('od', -1.45, -.055, -Z - .13 - .148 * i, 2.9, .028, .14, DECKB, .003, uvrot=True, lm=.7)
    zr = -Z - 1.86
    for x in (-2.88, -1.95, -.98, 0): box('rp', x, .42, zr, .09, 1.0, .09, POST, .005, uvrot=True, lm=.7)
    box('rt', -1.44, .93, zr, 2.98, .035, .14, POST, .005, uvrot=True, lm=.7); box('rb', -1.44, .1, zr, 2.9, .05, .04, POST, .004, uvrot=True, lm=.6)
    for i in range(24): box('bal', -2.8 + i * .118, .5, zr, .032, .8, .032, POST, .003, uvrot=True, lm=.6)
    lathe('block', 1.18, -.35, Z + .75, [(0, 0), (.235, 0), (.225, .1), (.205, .5), (.215, 1.02), (.21, 1.03), (0, 1.03)], BARK, 28, cap=False, lm=.6); cyl('bt', 1.18, .675, Z + .75, .205, .008, CUT, 28)
    with Made() as near:
        table(); c = wood_chair(CHAIR); dupgroup(c, 0, 0, .85, 0); group(c, 0, 0, -.85, 180)
        tumbler(.49, .7405, -.38, GLASS, TEA, ice=ICE); tumbler(-.49, .7405, .40, GLASS, TEA, ice=ICE)
    for o in near.objs: o['near'] = 1
    lantern(.80, .815, -Z + .03); lantern(-2.3, 1.42, Z - .16)
    tube('hook', bent([(-2.3, 1.80, Z - .03), (-2.3, 1.80, Z - .16), (-2.3, 1.75, Z - .16)], .03), .005, IRON, 6)
    paddle(-.62, .62, Z - .07, 3); paddle(-.78, .60, Z - .075, -2)
    # bench under the cottage window
    for i in range(3): box('bs', -1.5, .43, Z - .42 + .13 * i, 1.5, .03, .122, CEDARL, .004, uvrot=True)
    for x in (-2.12, -.88): box('bl', x, .21, Z - .29, .05, .41, .34, CEDARL, .005, uvrot=True)
    box('cu', -1.75, .49, Z - .29, .75, .09, .37, CUSHION, .035, 4); fit('decor.pillows', -1.85, .53, Z - .2, 180, .6, lm=.7, lite=True); mug(-1.06, .4455, Z - .3, CREAM, liquid=TEA)
    for i in range(11):  # firewood
        row = 0 if i < 5 else 1 if i < 9 else 2; o = cyl('log', .85 + (i - (0, 5, 9)[row]) * .135 + row * .065, .07 + row * .115, Z - .12, rnd.uniform(.05, .068), .36, BARK, 12, rot=(90, 0, 0), bevel=.004)
        o.data.materials.append(CUT)
        for f in o.data.polygons:
            if abs(f.normal.z) > .9: f.material_index = 1
    for s in (0, 1):
        lathe('boot', -2.45 + s * .13, 0, Z - .2, [(.05, 0), (.052, .02), (.048, .1), (.052, .3), (.056, .33), (.05, .33), (.045, .1)], BOOT, 16, cap=False); box('toe', -2.45 + s * .13, .045, Z - .28, .1, .09, .17, BOOT, .035, 4)
    for x, l in ((2.48, 4), (2.56, -3)): tube('rod', [(x, 0, -Z + .14), (x + .01 * l, 1.1, -Z + .14), (x + .03 * l, 2.1, -Z + .15)], [.012, .008, .002], IRON, 6)
    box('tackle', 2.2, .11, -Z + .25, .4, .2, .2, TACK, .012, 3); box('tl', 2.2, .222, -Z + .25, .41, .03, .21, TACK, .01, 3); tube('th', bent([(2.12, .235, -Z + .25), (2.12, .27, -Z + .25), (2.28, .27, -Z + .25), (2.28, .235, -Z + .25)], .015), .006, IRON, 6)
    tube('coil', [(2.35 + .13 * math.cos(i * .5) * (1 + .02 * math.sin(i)), .015 + .0032 * i, -1.35 + .13 * math.sin(i * .5)) for i in range(60)], .009, ROPE, 6)
    quad('rug', [(-1.9, .003, 1.75), (-.9, .003, 1.75), (-.9, .003, .95), (-1.9, .003, .95)], RUG, nx=20, ny=16, fn=lambda u, v, p: p + Vector((.01 * math.sin(v * 9), .012 * math.sin(u * 11), .004 + .003 * math.sin(u * 14 + v * 9))))


BACK = [('lake', ('bd_lake', 'lake'), 180, 3.6, 125), ('yard', ('bd_yard', 'yard'), 0, 2.6, 105)]


def lights():
    for n, p, az, e, sp in BACK: picture_wall(n, art(*p), az, e, sp)
    nt = bpy.context.scene.world.node_tree; bg = nt.nodes['Background']
    tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); cr = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs[2], cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0])
    cr.color_ramp.elements[0].color = (.10, .085, .06, 1); cr.color_ramp.elements.new(.03).color = (1.0, .66, .42, 1); cr.color_ramp.elements[-1].color = (.42, .55, .80, 1)
    bg.inputs[1].default_value = 6.5
    area('fill', 0, 2.4, 0, 4.5, 4, 48, (1, .84, .66))
    point('lantern', .80, .94, -Z + .03, 3); point('lantern2', -2.3, 1.55, Z - .16, 5); point('inside', -1.42, 1.35, Z + 1., 16, (1, .7, .4), .1)
    return sun('key', SUN, 6.5, (1, .74, .44), 5)

# where moving things are lit from: (x, height, z)
PROBES = {'cooler': (1.4, .35, -1.3), 'deck': (-1.4, .5, -2.9), 'lake': (0, .6, -12), 'yard': (1.2, .9, 3.0), 'window': (-1.8, 1.25, 2.72)}


def props():
    """Moving pieces, each modelled round its own pivot at the board origin (y = 0 in the file)."""
    reset(); materials(); O = -FLOOR  # height that lands on file y = 0
    ST = mat('coolersteel', (.42, .43, .42), .38, .9); PL = mat('coolerplastic', (.72, .71, .66), .5); GR = mat('coolerbase', (.10, .20, .14), .45, .1)
    MEAT = mat('sausage', (.42, .10, .045), .32); GRN = mat('rind', (.05, .16, .04), .4); PINK = mat('melon', (.72, .10, .07), .35); PALE = mat('pith', (.75, .80, .58), .5); HULL = mat('hull', (.30, .07, .045), .35); INN = mat('hullin', (.62, .42, .24), fit='wall.oak', scale=1.)
    out = {}
    with Made() as t:  # open box, 60 x 38 x 36 cm, floor of the box at y = 0
        w, h, d, k = .60, .36, .36, .035
        box('b', 0, O + .02, 0, w, .04, d, GR, .008)
        for s in (-1, 1):
            box('s', 0, O + h / 2 + .02, s * (d - k) / 2, w, h - .04, k, GR, .012, 3); box('s', s * (w - k) / 2, O + h / 2 + .02, 0, k, h - .04, d, GR, .012, 3)
            box('r', 0, O + h - .005, s * (d - k) / 2, w + .004, .03, k + .006, PL, .008, 3); box('r', s * (w - k) / 2, O + h - .005, 0, k + .006, .03, d + .004, PL, .008, 3)
            box('l', 0, O + h / 2 + .02, s * (d / 2 - k), w - 2 * k, h - .06, .004, PL, 0); box('l', s * (w / 2 - k), O + h / 2 + .02, 0, .004, h - .06, d - 2 * k, PL, 0)
            tube('h', bent([(s * w / 2, O + .24, -.06), (s * (w / 2 + .035), O + .24, -.06), (s * (w / 2 + .035), O + .24, .06), (s * w / 2, O + .24, .06)], .015), .007, ST, 6)
        box('in', 0, O + .05, 0, w - 2 * k, .01, d - 2 * k, PL, 0); box('latch', 0, O + h - .04, d / 2 + .006, .05, .06, .012, ST, .004)
        for q in (.10, .26): box('band', 0, O + q, d / 2 + .001, w - .02, .012, .004, ST, .001)
    out['cooler'] = t.objs
    with Made() as t:  # lid, hinge line at the origin, closed = reaching toward +z
        box('l', 0, O + .03, .18, .61, .055, .37, PL, .02, 4); box('l2', 0, O + .062, .18, .5, .016, .26, PL, .007, 3); box('gk', 0, O + 0, .18, .50, .012, .26, mat('gasket', (.05, .05, .05), .8), .004)
    out['lid'] = t.objs
    with Made() as t:  # sausage string, hangs down from the mouth at the origin
        for i in range(5):
            a = i * .15; z = -.02 + .02 * math.sin(i * 2.2); x0 = .012 * math.sin(i * 1.7)
            pts = [(x0 + .012 * math.sin(k / 10 * math.pi), O - a - .128 * k / 10, z + .012 * math.sin(k / 10 * math.pi)) for k in range(11)]
            tube('sg', pts, [.003, .012, .0165, .018, .0185, .0185, .0185, .018, .0165, .012, .003], MEAT, 12); tube('st', [(x0, O - a - .125, z), (x0, O - a - .153, z)], .0028, MEAT, 6)
    out['sausage'] = t.objs
    with Made() as t:  # bottle lying across the mouth
        lathe('bt', 0, O, 0, [(0, -.11), (.03, -.11), (.033, -.10), (.033, .03), (.013, .085), (.013, .115), (0, .115)], mat('bottle', (.06, .16, .06), .08), 24, cap=False, rot=(0, 90, 0)); lathe('lb', 0, O, 0, [(.0335, -.07), (.0335, .01)], CREAM, 24, cap=False, rot=(0, 90, 0)); lathe('cp', 0, O, 0, [(.0145, .11), (.0145, .123), (0, .124)], RED, 14, cap=False, rot=(0, 90, 0))
    out['bottle'] = t.objs
    with Made() as t:  # quarter of a watermelon, wider than the thief
        for R, m, w0 in ((.17, GRN, .10), (.162, PALE, .1005), (.15, PINK, .101)):
            bm = bmesh.new(); n = 24; f1 = []; f2 = []
            for i in range(n + 1): a = math.pi + math.pi * i / n; f1.append(bm.verts.new((R * math.cos(a), -w0 / 2, R * math.sin(a) * .85))); f2.append(bm.verts.new((R * math.cos(a), w0 / 2, R * math.sin(a) * .85)))
            bm.faces.new(f1); bm.faces.new(f2[::-1])
            for i in range(n): bm.faces.new((f1[i + 1], f1[i], f2[i], f2[i + 1]))
            bm.faces.new((f1[0], f1[-1], f2[-1], f2[0])); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = obj('ml', bm, m, 30); o.location = V(0, O + .06, 0)
        for i in range(9):
            for s in (-1, 1): a = math.pi * (1.1 + .1 * i); lathe('sd', .105 * math.cos(a), O + .06 + .09 * math.sin(a), s * .0512, [(0, -.004), (.004, 0), (0, .006)], BOOT, 6, cap=False)
    out['melon'] = t.objs
    # canoe 4.6 m, bow to +x, waterline at y = 0
    bm = bmesh.new(); n, k = 40, 14; rows = []
    for i in range(n + 1):
        u = i / n * 2 - 1; L = 2.3 * u; b = .43 * max(0, 1 - abs(u) ** 2.6) ** .85; sheer = .28 + .26 * abs(u) ** 3; keel = -.12 + .42 * max(0, abs(u) - .86) / .14 * .5; r = []
        for j in range(k + 1):
            a = math.pi * j / k; c = math.cos(a); q = abs(math.sin(a)) ** .62; r.append(bm.verts.new((L, -b * c * (1 if abs(c) < .999 else 1), sheer + (keel - sheer) * q)))
        rows.append(r)
    for a, b in zip(rows, rows[1:]):
        for j in range(k): bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0005); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    with Made() as t:
        h = obj('hull', bm, HULL, 50); h.data.materials.append(INN); md = h.modifiers.new('s', 'SOLIDIFY'); md.thickness = .014; md.offset = -1; md.material_offset = 1; md.material_offset_rim = 1
        for s in (-1, 1): tube('gw', [(2.3 * u, O + .29 + .26 * abs(u) ** 3, s * .435 * max(0, 1 - abs(u) ** 2.6) ** .85) for u in [i / 20 * 2 - 1 for i in range(21)]], .014, INN, 6)
        for x, m in ((-1.15, INN), (0, INN), (1.05, INN)): bw = .43 * (1 - abs(x / 2.3) ** 2.6) ** .85; box('th', x, O + .24, 0, .22 if x else .06, .02, 2 * bw - .02, m, .006, uvrot=True)
        tube('pd', [(-.6, O + .27, -.2), (.9, O + .25, .12)], .014, INN, 8); box('bg', .45, O + .02, .05, .4, .26, .3, mat('pack', (.13, .16, .08), .9), .07, 4)
    out['canoe'] = t.objs
    return out
