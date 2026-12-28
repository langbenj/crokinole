"""Grandma's kitchen in morning sun. Run: python kitchenscene.py preview|render|export|probes [args]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from panolib import *
import panolib as L
from barscene import BOTTLES, frame as _frame

OUT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../packages/client/public/models/rooms/kitchen'))
F = FLOOR; H = lambda h: F + h
W, D, C = 2.70, 2.95, 2.55
CT = .915  # counter height
R = random.Random(11)
WN = (-1.95, -.75, 1.08, 2.08); WN2 = (1.02, 1.95, 1.08, 2.08); WF = (-2.35, -1.55, 1.08, 2.08)  # windows: x0 x1 y0 y1

def art():
    """crayon drawings for the fridge, and the tile motif; no words"""
    from PIL import Image, ImageDraw, ImageFilter
    p = '/tmp/crok-rooms-a/proptex'; os.makedirs(p, exist_ok=True); r = random.Random(2)
    def wob(d, pts, c, w=7):
        for k in range(3): d.line([(x + r.uniform(-2.5, 2.5), y + r.uniform(-2.5, 2.5)) for x, y in pts], c, w, joint='curve')
    a = Image.new('RGB', (420, 300), (244, 240, 228)); d = ImageDraw.Draw(a)
    wob(d, [(110, 250), (110, 140), (180, 80), (250, 140), (250, 250), (110, 250)], (190, 60, 50)); wob(d, [(165, 250), (165, 190), (200, 190), (200, 250)], (90, 60, 160)); wob(d, [(0, 252), (420, 250)], (70, 150, 60), 12)
    for i in range(12): t = i * math.tau / 12; wob(d, [(345 + 26 * math.cos(t), 60 + 26 * math.sin(t)), (345 + 46 * math.cos(t), 60 + 46 * math.sin(t))], (240, 180, 30), 5)
    d.ellipse((322, 37, 368, 83), fill=(245, 195, 40)); wob(d, [(300, 250), (300, 200), (285, 225), (300, 205), (315, 225)], (40, 60, 160), 5); d.ellipse((288, 172, 312, 198), outline=(40, 60, 160), width=5); a.save(p + '/draw1.png')
    a = Image.new('RGB', (300, 380), (250, 247, 238)); d = ImageDraw.Draw(a); d.ellipse((70, 170, 230, 300), fill=(215, 130, 50)); d.ellipse((95, 80, 205, 185), fill=(215, 130, 50)); d.polygon([(100, 110), (95, 50), (140, 88)], fill=(215, 130, 50)); d.polygon([(200, 110), (205, 50), (160, 88)], fill=(215, 130, 50))
    for x in (130, 170): d.ellipse((x - 7, 118, x + 7, 134), fill=(30, 60, 30))
    wob(d, [(150, 145), (140, 158), (130, 152)], (60, 30, 20), 4); wob(d, [(150, 145), (160, 158), (170, 152)], (60, 30, 20), 4); wob(d, [(230, 250), (270, 220), (255, 170)], (200, 110, 40), 16)
    for q in (-1, 1): [wob(d, [(150 + q * 20, 145 + i * 7), (150 + q * 75, 135 + i * 14)], (90, 60, 40), 2) for i in range(3)]
    a.save(p + '/draw2.png')
    g = Image.open(TEX + '/garden.png').convert('RGB').resize((1536, 658)); g.filter(ImageFilter.GaussianBlur(5)).save('/tmp/crok-rooms-a/garden_blur.png')
    return p

def mats():
    g = {}; A = art(); g['A'] = A
    dk, lt = (.25, .110, .036), (.56, .300, .115)
    for ax in 'xyz': g['oak' + ax] = wood('oak' + ax, dk, lt, ax, (.26, .42), .35)
    g['wall'] = plain('wall', (.80, .68, .40), .85, grime=.10); g['ceil'] = plain('ceil', (.84, .82, .76), .92, grime=.08); g['trim'] = plain('trim', (.86, .84, .78), .4, grime=.10, coat=.3)
    m = M('counter', coat=.35, coat_rough=.12); v = m.pos(); n = m.node('TexVoronoi', {'Vector': v, 'Scale': 260}).outputs[1]; n = m.node('RGBToBW', {'Color': n}).outputs[0]
    m.set(color=m.ramp(n, (.18, (.44, .38, .30)), (.30, (.78, .73, .63)), (.8, (.84, .80, .71)), (.92, (.62, .56, .46))), rough=.3); g['counter'] = m
    # square wall tiles, a few with the rose print
    m = M('tile', coat=.7, coat_rough=.06); v = m.pos(1, jitter=False); sx = m.node('SeparateXYZ', {'Vector': v}); T = .108
    cell = lambda q: m.math('FRACT', m.math('DIVIDE', q, T)); idx = lambda q: m.math('FLOOR', m.math('DIVIDE', q, T))
    ed = lambda q: m.math('MULTIPLY', m.math('ABSOLUTE', m.math('SUBTRACT', cell(q), .5)), 2)
    along = m.math('ADD', sx.outputs[0], sx.outputs[1]); e = m.math('MAXIMUM', ed(along), ed(sx.outputs[2])); gr = m.ramp(e, (.955, 0.), (.975, 1.))
    rnd = m.node('TexWhiteNoise', {'Vector': m.node('CombineXYZ', {'X': idx(along), 'Y': idx(sx.outputs[2])}).outputs[0]}).outputs[0]
    uv = m.node('CombineXYZ', {'X': m.math('MULTIPLY', cell(along), .23), 'Y': m.math('ADD', m.math('MULTIPLY', cell(sx.outputs[2]), .23), .07)}).outputs[0]
    rose = m.img(TEX + '/curtain.png', box=False, vec=uv).outputs[0]; base = m.mix(m.math('MULTIPLY', rnd, .16), (.86, .84, .77), (.70, .66, .56))
    c = m.mix(m.ramp(rnd, (.90, 0.), (.905, 1.)), base, rose); m.set(color=m.mix(gr, c, (.52, .48, .40)), rough=m.math('MULTIPLY_ADD', gr, .6, .12)); m.bump(m.math('SUBTRACT', 1, m.ramp(e, (.90, 0.), (.985, 1.))), .5, .003); g['tile'] = m
    # worn checker lino
    m = M('lino', coat=.25, coat_rough=.25); v = m.pos(1, jitter=False); ck = m.node('TexChecker', {'Vector': v, 'Scale': 1 / .305, 'Color1': (.72, .66, .52, 1), 'Color2': (.24, .33, .25, 1)}).outputs[0]
    n = m.noise(3, 6, .7, v); m.set(color=m.mix(m.math('MULTIPLY', m.ramp(n, (.4, 0.), (.7, 1.)), .35), ck, (.40, .33, .23)), rough=m.math('MULTIPLY_ADD', m.noise(9, 5, .6, v), .35, .15)); g['floor'] = m
    # printed cotton: light comes through it
    def cloth(name, tr=.62, times=1.25, tint=(1, 1, 1)):
        m = M(name, rough=.95, sheen=.2); uv = m.node('Mapping', {'Vector': m.node('TexCoord').outputs['UV'], 'Scale': (times, times, times)}).outputs[0]; c = m.img(TEX + '/curtain.png', box=False, vec=uv).outputs[0]
        if tint != (1, 1, 1): c = m.mix(1, c, tint, 'MULTIPLY')
        m.set(color=c); t = m.node('BsdfTranslucent', {'Color': c}); mx = m.node('MixShader', {'Fac': tr}); m.l.new(m.b.outputs[0], mx.inputs[1]); m.l.new(t.outputs[0], mx.inputs[2]); m.l.new(mx.outputs[0], m.n['Material Output'].inputs[0]); return m
    g['curtain'] = cloth('curtain'); g['towel'] = cloth('towel', .1, 1.6, (.8, .9, .85))
    g['enamel'] = plain('enamel', (.86, .85, .80), .16, grime=.08, coat=.6); g['mint'] = plain('mint', (.42, .66, .56), .16, grime=.08, coat=.7); g['chrome'] = plain('chrome', (.80, .80, .79), .10, 1, .15); g['iron'] = plain('iron', (.03, .03, .03), .55, .6, .4); g['brass'] = plain('brass', (.62, .42, .17), .28, 1, .4); g['black'] = plain('black', (.02, .02, .02), .35)
    g['ceram'] = plain('ceram', (.80, .76, .66), .2, grime=.12, coat=.5); g['blue'] = plain('blue', (.10, .20, .38), .22, coat=.5); g['red'] = plain('red', (.55, .05, .035), .25, coat=.5); g['terra'] = plain('terra', (.50, .20, .10), .8, grime=.5); g['wood'] = wood('spoon', (.30, .16, .07), (.58, .37, .19), 'y', (.5, .7), 0)
    g['clear'] = glass('clear', (.97, .98, .97)); g['crust'] = plain('crust', (.62, .33, .11), .6, grime=.6); m = g['crust']; m.bump(m.noise(60, 4, .6), .6, .004); g['cherry'] = plain('cherry', (.28, .012, .015), .12, coat=.8); g['flour'] = plain('flour', (.85, .80, .70), .9); g['pasta'] = plain('pasta', (.80, .58, .25), .7); g['green'] = plain('green', (.10, .30, .06), .6); g['orange'] = plain('orange', (.80, .30, .03), .45); g['yellow'] = plain('yellow', (.85, .62, .08), .4); g['apple'] = plain('apple', (.55, .05, .04), .3, coat=.4)
    g['garden'] = picture('garden', '/tmp/crok-rooms-a/garden_blur.png', emit=2.7); g['boat'] = picture('boat', TEX + '/pic_boat.png', .25, 1); g['dog'] = picture('dog', TEX + '/pic_dog.png', .25, 1); g['paper'] = plain('paper', (.80, .76, .66), .9)
    g['draw1'] = picture('draw1', A + '/draw1.png', .8); g['draw2'] = picture('draw2', A + '/draw2.png', .8)
    return g

def door(g, x0, x1, y0, y1, z, face, knob=None, drawer=False):
    """framed oak door; x span on a wall that looks along +-z"""
    q = lambda d0, d1: (z + face * d0, z + face * d1); t = .052 if not drawer else .03
    span(x0, x1, y0, y1, *q(0, .012), g['oakx' if drawer else 'oaky'], .004)
    for a, b in ((x0, x0 + t), (x1 - t, x1)): span(a, b, y0, y1, *q(.012, .021), g['oaky'], .003)
    for a, b in ((y0, y0 + t), (y1 - t, y1)): span(x0 + t, x1 - t, a, b, *q(.012, .0205), g['oakx'], .003)
    if not drawer: span(x0 + t + .016, x1 - t - .016, y0 + t + .016, y1 - t - .016, *q(.012, .0195), g['oaky'], .008)
    if knob: lathe([(0, 0), (.007, 0), (.006, .012), (.014, .017), (.0155, .024), (.010, .030), (0, .031)], (knob[0], knob[1], z + face * .02), g['brass'], 18, rot=(face * math.pi / 2, 0, 0))
def base(g, x0, x1, z, face, n):
    """run of floor cabinets against the wall at z"""
    d = .58; f = z + face * d; lo, hi = sorted((z, f)); span(x0, x1, H(.10), H(CT - .04), lo, hi, g['oaky'], .002); span(x0, x1, F, H(.10), lo + (.06 if face < 0 else 0), hi - (.06 if face > 0 else 0), g['black'], 0); w = (x1 - x0) / n
    for i in range(n):
        a, b = x0 + i * w + .012, x0 + (i + 1) * w - .012; door(g, a, b, H(.72), H(.862), f, face, ((a + b) / 2, H(.79)), True); door(g, a, b, H(.125), H(.70), f, face, ((b - .03) if i % 2 == 0 else (a + .03), H(.64)))
def counter(g, x0, x1, z, face):
    d = .625; lo, hi = sorted((z, z + face * d)); span(x0, x1, H(CT - .038), H(CT), lo, hi, g['counter'], .010, seg=3); span(x0, x1, H(CT), H(CT + .10), *sorted((z, z + face * .018)), g['counter'], .004)
def upper(g, x0, x1, z, face, n, y0=1.42, y1=2.18):
    d = .33; f = z + face * d; span(x0, x1, H(y0), H(y1), *sorted((z, f)), g['oaky'], .003); w = (x1 - x0) / n
    for i in range(n): a, b = x0 + i * w + .010, x0 + (i + 1) * w - .010; door(g, a, b, H(y0 + .015), H(y1 - .015), f, face, ((b - .03) if i % 2 == 0 else (a + .03), H(y0 + .10)))
    span(x0 - .015, x1 + .015, H(y1), H(y1 + .05), *sorted((z, f + face * .03)), g['oakx'], .014)
def curtain(g, x0, x1, y0, y1, z, face, full=2.0, pull=0.0, mat='curtain', seed=0):
    """gathered cloth; pull drags the lower inner corner toward x0"""
    r = random.Random(seed); nx, ny = 90, 26; bm = bmesh.new(); uv = bm.loops.layers.uv.new('UVMap'); vs = []; ph = [r.uniform(0, 6) for _ in range(4)]; w = abs(x1 - x0)
    for j in range(ny + 1):
        v = j / ny; row = []
        for i in range(nx + 1):
            u = i / nx; amp = .020 + .012 * (1 - v); fold = amp * math.sin(u * 7.5 * math.tau * w / .55 + ph[0] + .5 * math.sin(v * 3 + ph[1])) + .008 * math.sin(u * 23 + ph[2] + v * 2)
            s = 1 - pull * math.sin(min(1, (1 - v) * 1.25) * math.pi * .62) ** 1.5; x = x0 + (x1 - x0) * u * s; row.append((bm.verts.new(P(x, y0 + (y1 - y0) * v + .006 * math.sin(u * 40 + ph[3]) * (v < .02), z + face * (.03 + fold))), (u * w * full, v * (y1 - y0))))
        vs.append(row)
    for j in range(ny):
        for i in range(nx):
            q = (vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]); f = bm.faces.new([a for a, _ in q])
            for l, (_, t) in zip(f.loops, q): l[uv].uv = t
    return L._finish(bm, g[mat], 'curtain', smooth=True)
def window(g, w, z, face):
    x0, x1, y0, y1 = w[0], w[1], H(w[2]), H(w[3]); t = .07; q = lambda a, b: sorted((z + face * a, z + face * b))
    for a in (x0, x1): span(a - t / 2, a + t / 2, y0 - .02, y1 + .02, *q(-.12, .025), g['trim'], .006)
    for a in (y0, y1): span(x0 - .06, x1 + .06, a - t / 2, a + t / 2, *q(-.12, .07 if a == y0 else .028), g['trim'], .006)
    m = (y0 + y1) / 2; span(x0, x1, m - .02, m + .02, *q(-.06, -.02), g['trim'], .004); c = (x0 + x1) / 2; span(c - .011, c + .011, m, y1, *q(-.055, -.03), g['trim'], .003)
    gz = z - face * 1.4; k = 2.6; o = quad(((x0 - k, y0 - 1.5, gz), (x1 + k, y0 - 1.5, gz), (x1 + k, y1 + 1.0, gz), (x0 - k, y1 + 1.0, gz)) if face > 0 else ((x1 + k, y0 - 1.5, gz), (x0 - k, y0 - 1.5, gz), (x0 - k, y1 + 1.0, gz), (x1 + k, y1 + 1.0, gz)), g['garden']); o['side'] = -1 if z < 0 else 1; o['layer'] = 'back'; o.visible_shadow = False
    area((c, m, z - face * .10), (c, m - .5, 0), (x1 - x0, y1 - y0), (.82, .90, 1), 24)
    # cafe rod, two panels and a valance
    tube([(x0 - .10, y1 + .06, z + face * .06), (x1 + .10, y1 + .06, z + face * .06)], .008, g['brass'], smooth=False); pw = (x1 - x0) * .34
    curtain(g, x0 - .09, x0 - .09 + pw, y0 - .10, y1 + .07, z + face * .02, face, pull=.42, seed=1); curtain(g, x1 + .09, x1 + .09 - pw, y0 - .10, y1 + .07, z + face * .02, face, pull=.42, seed=2); curtain(g, x0 - .08, x1 + .08, y1 - .16, y1 + .085, z + face * .045, face, seed=3)
def wall(g, z, face, holes):
    xs = [-W]; q = sorted((z, z - face * .14))
    for h in sorted(holes): span(xs[-1], h[0], F, H(C), *q, g['wall'], 0); span(h[0], h[1], F, H(h[2]), *q, g['wall'], 0); span(h[0], h[1], H(h[3]), H(C), *q, g['wall'], 0); xs.append(h[1])
    span(xs[-1], W, F, H(C), *q, g['wall'], 0)
    xs = [-W]
    for h in sorted(holes): span(xs[-1], h[0], H(CT + .1), H(1.42), *sorted((z, z + face * .008)), g['tile'], 0); span(h[0], h[1], H(CT + .1), H(h[2]), *sorted((z, z + face * .008)), g['tile'], 0); xs.append(h[1])
    span(xs[-1], W, H(CT + .1), H(1.42), *sorted((z, z + face * .008)), g['tile'], 0)
def canister(g, x, z, h, r, m='ceram'): lathe([(0, 0), (r, 0), (r, .008), (r * .985, h - .01), (r * 1.02, h), (r * 1.02, h + .014), (r * .8, h + .026), (.012, h + .03), (.014, h + .044), (.006, h + .052), (0, h + .052)], (x, H(CT), z), g[m], 32); lathe([(r + .0006, h * .30), (r + .0006, h * .34)], (x, H(CT), z), g['blue'], 32); lathe([(r + .0006, h * .72), (r + .0006, h * .76)], (x, H(CT), z), g['blue'], 32)
def mug(g, x, y, z, m, a=0):
    lathe([(0, 0), (.036, 0), (.040, .005), (.041, .09), (.0395, .094), (.037, .09), (.036, .01), (0, .008)], (x, y, z), g[m], 28); tube([(x + .040 * math.cos(a), y + .075, z + .040 * math.sin(a)), (x + .070 * math.cos(a), y + .074, z + .070 * math.sin(a)), (x + .072 * math.cos(a), y + .030, z + .072 * math.sin(a)), (x + .040 * math.cos(a), y + .022, z + .040 * math.sin(a))], .0055, g[m])
def pie(g, x, y, z, cut=False):
    lathe([(0, .004), (.105, .004), (.135, .038), (.148, .040), (.148, .044), (.134, .043), (.103, .008), (0, .008)], (x, y, z), g['clear'], 48); lathe([(0, .008), (.103, .009), (.130, .036), (.128, .040), (0, .042)], (x, y, z), g['cherry'], 48)
    n = 34
    for i in range(n): t = i * math.tau / n; o = lathe([(0, -.012), (.011, -.007), (.013, 0), (.011, .007), (0, .012)], (x + .134 * math.cos(t), y + .045, z + .134 * math.sin(t)), g['crust'], 12); o.scale = (1, 1, .8)
    for i in range(-3, 4):
        for ax in (0, 1):
            o_ = i * .034; l = math.sqrt(max(0, .128 ** 2 - o_ * o_)); q = [(-l, o_), (-l / 2, o_), (0, o_), (l / 2, o_), (l, o_)]; tube([(x + (a if ax else b), y + .044 + (.004 if (k + i + ax) % 2 else 0), z + (b if ax else a)) for k, (a, b) in enumerate(q)], .0085, g['crust'], res=2)

def build():
    s = reset(); g = mats(); s.world.node_tree.nodes['Background'].inputs[0].default_value = (.55, .70, 1, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = .35
    Scene.layer = 'shell'
    for sd in (-1, 1):
        span(-W, W, F - .02, F, 0, sd * D, g['floor'], 0); span(-W, W, H(C), H(C) + .02, 0, sd * D, g['ceil'], 0)
        for x in (-1, 1):
            span(x * W, x * (W + .05), F, H(C), 0, sd * D, g['wall'], 0); span(*sorted((x * W, x * (W - .016))), F, H(.11), 0, sd * D, g['trim'], .004); span(*sorted((x * W, x * (W - .024))), H(.92), H(.985), 0, sd * D, g['trim'], .008)
            for i in range(26): z_ = sd * (i + .5) * D / 26; span(*sorted((x * W, x * (W - .010))), H(.11), H(.92), z_ - D / 52 + .002, z_ + D / 52 - .002, g['trim'], .003)
        span(-W, W, H(C - .06), H(C), *sorted((sd * D, sd * (D - .045))), g['trim'], .014)
    wall(g, -D, 1, [WN, WN2]); wall(g, D, -1, [WF]); window(g, WN, -D, 1); window(g, WN2, -D, 1); window(g, WF, D, -1)

    # ================================================= near half
    Scene.layer = 'big'
    base(g, -W, W, -D, 1, 11); counter(g, -W, W, -D, 1); upper(g, -W, -2.10, -D, 1, 1); upper(g, -.60, .88, -D, 1, 3); upper(g, 2.10, W, -D, 1, 1)
    Scene.layer = 'small'; Y = H(CT)
    # sink and tap under the right window
    span(1.12, 1.86, Y - .004, Y + .006, -D + .10, -D + .54, g['chrome'], .003); span(1.17, 1.81, Y + .0062, Y + .0068, -D + .15, -D + .50, g['black'], 0); tube([(1.49, Y, -D + .12), (1.49, Y + .20, -D + .12), (1.49, Y + .27, -D + .19), (1.49, Y + .26, -D + .28), (1.49, Y + .21, -D + .30)], .011, g['chrome'])
    for a in (1.38, 1.60): lathe([(0, 0), (.02, 0), (.018, .02), (.03, .035), (.028, .045), (0, .05)], (a, Y, -D + .12), g['chrome'], 16)
    # toaster (slots line up with the live toast): centre 1.0, -2.55
    tx, tz = .98, -2.60
    extrude([(-.135, .012), (.135, .012), (.140, .05), (.135, .14), (.115, .182), (.08, .195), (-.08, .195), (-.115, .182), (-.135, .14), (-.140, .05)], .165, (tx, Y, tz), g['chrome'], 'z', .012, smooth=False); span(tx - .142, tx + .142, Y, Y + .02, tz - .086, tz + .086, g['black'], .006)
    for q in (-1, 1): span(tx - .085, tx + .085, Y + .1945, Y + .1965, tz + q * .035 - .014, tz + q * .035 + .014, g['black'], 0)
    box((.012, .012, .04), (tx + .148, Y + .13, tz), g['black'], .004); tube([(tx - .14, Y + .03, tz - .06), (tx - .25, Y + .006, tz - .12), (tx - .30, Y + .01, -D + .03), (tx - .30, H(1.12), -D + .012)], .004, g['black'])
    span(tx - .335, tx - .265, H(1.10), H(1.215), -D + .008, -D + .014, g['trim'], .003)
    lathe([(0, 0), (.06, 0), (.095, .012), (.098, .014), (.06, .006), (0, .005)], (1.28 - .01, Y, -2.52), g['ceram'], 40)  # the plate the toast lands on is at 1.27, -2.52
    # canisters, crock, fruit, bread, cooling pie by the window
    for x, h, r in ((-.48, .20, .066), (-.32, .165, .058), (-.18, .13, .050)): canister(g, x, -D + .15, h, r)
    lathe([(0, 0), (.055, 0), (.062, .02), (.060, .14), (.064, .15), (.056, .15), (.054, .02), (0, .02)], (.30, Y, -D + .16), g['ceram'], 32)
    for i, a in enumerate((-.35, -.1, .15, .4)): tube([(.30 + a * .06, Y + .03, -D + .16), (.30 + a * .22, Y + .25, -D + .16 + .02 * (i % 2))], .0055, g['wood'], smooth=False); o = lathe([(0, 0), (.02, .012), (.026, .04), (.018, .07), (0, .078)], (.30 + a * .23, Y + .235, -D + .16 + .02 * (i % 2)), g['wood' if i != 2 else 'iron'], 16, rot=(0, 0, -a * .7)); o.scale = (1, .35, 1)
    lathe([(0, 0), (.06, 0), (.12, .05), (.15, .085), (.147, .087), (.115, .055), (.055, .008), (0, .007)], (.56, Y, -D + .24), g['blue'], 40)
    for i, (x, z, y, m) in enumerate(((-.05, .02, .055, 'apple'), (.05, .03, .055, 'orange'), (0, -.05, .055, 'yellow'), (.01, .01, .105, 'apple'), (-.065, -.045, .06, 'orange'))): lathe([(0, .004), (.012, 0), (.030, .012), (.037, .035), (.032, .058), (.012, .068), (0, .062)], (.56 + x, Y + y - .02, -D + .24 + z), g[m], 20)
    pie(g, -.75 + .02, Y + .018, -2.56)
    for i in range(9): span(-.73 - .17, -.73 + .17, Y + .012, Y + .016, -2.56 - .14 + i * .035 - .0015, -2.56 - .14 + i * .035 + .0015, g['chrome'], 0)
    span(-2.62, -2.28, Y, Y + .19, -D + .10, -D + .36, g['oakx'], .03, seg=4); lathe([(0, 0), (.011, 0), (.012, .018), (0, .02)], (-2.45, Y + .10, -D + .36), g['brass'], 14, rot=(math.pi / 2, 0, 0))
    glb(FIT + '_plain/plant.table.glb', (-1.72, H(1.108), -D - .02), .4, .62); mug(g, 2.28, Y, -2.62, 'blue', .6); lathe(BOTTLES[2], (2.02, Y, -D + .14), g['green'], 24)
    for x, m, h in ((2.40, 'pasta', .24), (2.53, 'flour', .19)): lathe([(0, 0), (.052, 0), (.054, h), (.045, h + .015), (.05, h + .03), (0, h + .032)], (x, Y, -D + .14), g['clear'], 28); lathe([(0, .004), (.049, .004), (.050, h * .8), (0, h * .8)], (x, Y, -D + .14), g[m], 24)
    # towel on a rail, hooks with mugs under the cupboard
    for i in range(5): tube([(-.45 + i * .10, H(1.42), -D + .22), (-.45 + i * .10, H(1.40), -D + .22), (-.45 + i * .10, H(1.385), -D + .235), (-.45 + i * .10, H(1.40), -D + .245)], .002, g['brass']); mug(g, -.45 + i * .10, H(1.295), -D + .235 - .045, ('red', 'ceram', 'blue', 'yellow', 'ceram')[i], math.pi / 2)
    curtain(g, -2.12, -1.86, H(.42), H(.83), -D + .635, 1, .9, 0, 'towel', 5)

    # ================================================= far half: fridge, counter with the pie, stove, clock
    Scene.layer = 'big'
    fx0, fx1, fz = 1.86, 2.60, D - .68
    o = span(fx0, fx1, H(.06), H(1.66), fz, D - .02, g['mint'], .07, seg=6); o.data.shade_smooth(); span(fx0 + .02, fx1 - .02, F, H(.08), fz + .06, D - .05, g['black'], 0)
    for a, b in ((.10, 1.13), (1.15, 1.63)): o = span(fx0 + .008, fx1 - .008, H(a), H(b), fz - .045, fz + .012, g['mint'], .05, seg=5); o.data.shade_smooth()
    for a, b in ((.86, 1.06), (1.22, 1.40)): tube([(fx0 + .06, H(a), fz - .045), (fx0 + .06, H(a + .01), fz - .085), (fx0 + .06, H(b - .01), fz - .085), (fx0 + .06, H(b), fz - .045)], .011, g['chrome'])
    base(g, .42, 1.82, D, -1, 3); counter(g, .42, 1.82, D, -1); upper(g, .62, 1.80, D, -1, 2)
    base(g, -W, -1.30, D, -1, 3); counter(g, -W, -1.30, D, -1)
    sx0, sx1, sz = -1.28, -.52, D - .66  # stove
    span(sx0, sx1, H(.07), H(.90), sz, D - .02, g['enamel'], .014); span(sx0, sx1, H(.90), H(.918), sz - .012, D - .02, g['enamel'], .008); span(sx0, sx1, H(.918), H(1.16), D - .09, D - .02, g['enamel'], .03, seg=4)
    span(sx0 + .03, sx1 - .03, H(.24), H(.74), sz - .026, sz, g['enamel'], .014); span(sx0 + .16, sx1 - .16, H(.36), H(.60), sz - .029, sz - .024, g['black'], .01); span(sx0 + .03, sx1 - .03, H(.09), H(.21), sz - .02, sz, g['enamel'], .01)
    tube([(sx0 + .07, H(.695), sz - .02), (sx0 + .07, H(.70), sz - .065), (sx1 - .07, H(.70), sz - .065), (sx1 - .07, H(.695), sz - .02)], .011, g['chrome'])
    for i in range(5): x = sx0 + .11 + i * (sx1 - sx0 - .22) / 4; lathe([(0, 0), (.026, 0), (.027, .008), (.018, .012), (.017, .03), (0, .032)], (x, H(.82), sz - .001), g['black'], 22, rot=(-math.pi / 2, 0, 0))
    lathe([(0, 0), (.05, 0), (.052, .01), (.046, .012), (0, .012)], ((sx0 + sx1) / 2, H(1.06), D - .09), g['chrome'], 32, rot=(-math.pi / 2, 0, 0)); lathe([(0, .0125), (.044, .0125)], ((sx0 + sx1) / 2, H(1.06), D - .09), g['paper'], 32, rot=(-math.pi / 2, 0, 0))
    for x in (sx0 + .20, sx1 - .20):
        for z in (sz + .17, D - .24):
            lathe([(0, 0), (.095, 0), (.10, .004), (0, .005)], (x, H(.918), z), g['black'], 36); lathe([(.03, 0), (.045, .016), (.03, .02), (0, .02)], (x, H(.92), z), g['iron'], 24)
            for i in range(4): t = i * math.pi / 2 + .785; tube([(x + .11 * math.cos(t), H(.92), z + .11 * math.sin(t)), (x + .10 * math.cos(t), H(.947), z + .10 * math.sin(t)), (x + .025 * math.cos(t), H(.947), z + .025 * math.sin(t))], .0055, g['iron'], smooth=False)
    Scene.layer = 'small'
    kx, kz = sx1 - .20, D - .24  # kettle
    lathe([(0, 0), (.095, 0), (.105, .02), (.10, .07), (.07, .12), (.035, .135), (.03, .15), (.012, .155), (.014, .17), (0, .175)], (kx, H(.948), kz), g['red'], 36); tube([(kx - .09, H(1.02), kz), (kx - .135, H(1.06), kz), (kx - .155, H(1.085), kz)], .013, g['red']); tube([(kx - .07, H(1.06), kz), (kx - .06, H(1.16), kz), (kx, H(1.20), kz), (kx + .06, H(1.16), kz), (kx + .07, H(1.06), kz)], .008, g['black'])
    lathe([(0, 0), (.11, 0), (.115, .01), (.115, .13), (.119, .135), (.112, .135), (.110, .012), (0, .012)], (sx0 + .20, H(.948), sz + .17), g['chrome'], 40)
    for q in (-1, 1): tube([(sx0 + .20 + q * .113, H(1.055), sz + .15), (sx0 + .20 + q * .15, H(1.06), sz + .155), (sx0 + .20 + q * .15, H(1.06), sz + .185), (sx0 + .20 + q * .113, H(1.055), sz + .19)], .006, g['black'])
    curtain(g, sx0 + .24, sx1 - .24, H(.34), H(.71), sz - .072, -1, .9, 0, 'towel', 8)
    # hood shelf, pictures, clock
    pie(g, .92, Y + .018, 2.54); [span(.92 - .17, .92 + .17, Y + .012, Y + .016, 2.54 - .14 + i * .035 - .0015, 2.54 - .14 + i * .035 + .0015, g['chrome'], 0) for i in range(9)]
    canister(g, 1.62, D - .15, .19, .062); canister(g, 1.47, D - .15, .15, .054); lathe([(0, 0), (.05, 0), (.08, .06), (.07, .12), (.045, .16), (.055, .19), (.05, .19), (.04, .16), (0, .02)], (.56, Y, D - .18), g['blue'], 32)
    for i in range(9): t = R.uniform(0, 6.3); r_ = R.uniform(.02, .085); y = R.uniform(.28, .38); tube([(.56, Y + .12, D - .18), (.56 + r_ * .6 * math.cos(t), Y + y * .75, D - .18 + r_ * .6 * math.sin(t)), (.56 + r_ * math.cos(t), Y + y, D - .18 + r_ * math.sin(t))], .002, g['green']); lathe([(0, 0), (.012, .003), (.024, .014), (.022, .022), (.008, .018), (0, .02)], (.56 + r_ * math.cos(t), Y + y, D - .18 + r_ * math.sin(t)), g[('yellow', 'red', 'trim')[i % 3]], 12)
    cx, cy = -.92, H(1.80)
    lathe([(0, 0), (.165, 0), (.172, .012), (.168, .035), (.150, .038), (.146, .020), (0, .020)], (cx, cy, D - .001), g['red'], 56, rot=(-math.pi / 2, 0, 0)); lathe([(0, .0205), (.146, .0205)], (cx, cy, D - .001), g['paper'], 56, rot=(-math.pi / 2, 0, 0))
    for i in range(12): t = i * math.tau / 12; box((.005 if i % 3 else .010, .022 if i % 3 else .030, .002), (cx + .125 * math.sin(t), cy + .125 * math.cos(t), D - .023), g['black'], 0, rot=(0, 0, -t))
    for t, l, w_ in ((4.35, .075, .009), (1.05, .115, .006)): box((w_, l, .002), (cx - math.sin(t) * -l / 2, cy + math.cos(t) * l / 2, D - .026), g['black'], .0005, rot=(0, 0, -t))
    lathe([(0, 0), (.125, 0), (.135, .02), (.150, .34), (.155, .35), (.150, .36), (.13, .40), (.05, .425), (0, .428)], (-.05, F, D - .22), g['enamel'], 44); lathe([(.1525, .30), (.1535, .315), (.1535, .33), (.1525, .34)], (-.05, F, D - .22), g['red'], 44); tube([(-.09, H(.425), D - .22), (-.08, H(.455), D - .22), (-.02, H(.455), D - .22), (-.01, H(.425), D - .22)], .006, g['black'])
    # fridge front: drawings and magnets (one drawing is live: see kitchen.ts)
    zf = fz - .0465
    quad(((2.42, H(.76), zf - .001), (2.20, H(.78), zf - .001), (2.215, H(1.05), zf - .001), (2.435, H(1.03), zf - .001)), g['draw2'])
    for x, y, m in ((2.32, 1.03, 'red'), (2.12, 1.55, 'yellow'), (2.45, 1.30, 'blue'), (2.38, 1.52, 'green'), (2.02, .62, 'orange')): lathe([(0, 0), (.014, 0), (.015, .004), (.010, .008), (0, .009)], (x, H(y), zf - .001), g[m], 18, rot=(-math.pi / 2, 0, 0))
    canister(g, -1.52, D - .16, .22, .07, 'red'); mug(g, -1.75, Y, 2.55, 'ceram', 2.2); span(-2.45, -2.02, Y, Y + .018, 2.45, 2.74, g['wood'], .006); lathe([(0, 0), (.012, .0), (.014, .10), (.026, .115), (.026, .345), (.014, .36), (.012, .46), (0, .46)], (-2.42, Y + .046, 2.66), g['wood'], 22, rot=(0, .3, -math.pi / 2))
    for (c, y, w, h, m) in ((-1.5, 1.62, .36, .27, 'boat'), (-2.05, 1.60, .24, .32, 'dog')): _frame(dict(g, black=g['oaky']), c, H(y), w, h, m, x=W - .003, face=-1, wood_m='black')
    for (c, y, w, h, m) in ((1.35, 1.62, .24, .32, 'dog'), (1.95, 1.60, .36, .27, 'boat')): _frame(dict(g, black=g['oaky']), c, H(y), w, h, m, x=-W + .003, face=1, wood_m='black')

    # ================================================= centre
    Scene.layer = 'table'
    span(-.55, .55, -.052 - .04, -.052, -.55, .55, g['oakx'], .006); lathe([(0, 0), (.40, 0), (.40, .05), (0, .05)], (0, -.052, 0), plain('b', (.55, .33, .14), .35), 60)
    for x in (-.48, .48):
        for zz in (-.48, .48): span(x - .035, x + .035, F, -.092, zz - .035, zz + .035, g['trim'], .004)
    for q in (-1, 1): span(-.21, .21, H(.42), H(.45), q * .85 - .2, q * .85 + .2, g['oakx']); span(-.21, .21, H(.45), H(.93), q * 1.06 - .012, q * 1.06 + .012, g['oaky'])
    crowd('kitchen')
    sun((1.15, -1.05, 2.95), (1, .80, .55), 9.5, .03)
    area((0, H(C - .04), 0), (0, F, 0), (2.4, 2.4), (1, .93, .82), 26)
    return g

LAYERS = ('back', 'shell', 'big', 'small')
if __name__ == '__main__':
    a = sys.argv[1:]; build(); cmd = a[0]
    if cmd == 'preview':
        for v in (a[1] if len(a) > 1 else 'near,far').split(','): preview(f'/tmp/crok-rooms-a/kitchen_{v}.jpg', -1 if v == 'near' else 1, int(a[2]) if len(a) > 2 else 960, int(a[3]) if len(a) > 3 else 24)
    elif cmd == 'export': os.makedirs(OUT, exist_ok=True); export('/tmp/crok-rooms-a/kitchen_raw.glb', LAYERS)
    elif cmd == 'render':
        os.makedirs(OUT, exist_ok=True); w = a[1] if len(a) > 1 else 'both'; ly = None if len(a) < 3 or a[2] == 'all' else a[2].split(',')
        for n, sd in (('near', -1), ('far', 1)):
            if w in (n, 'both'): render_half(OUT, sd, LAYERS, int(a[3]) if len(a) > 3 else 2048, int(a[4]) if len(a) > 4 else 28, only=ly, post=len(a) > 5)
    elif cmd == 'probes':
        capture(OUT); json.dump({k: ambient_cube((x, H(1.15), z)) for k, (x, z) in dict(grandma=(1.35, 2.0), cat=(-1.45, -2.25), toast=(1.0, -2.2), table=(0, 1.0)).items()}, open(OUT + '/probes.json', 'w'))
