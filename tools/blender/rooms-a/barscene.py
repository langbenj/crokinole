"""Neighbourhood bar at night. Run: python barscene.py preview|render|export|probes [args]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from panolib import *
import panolib as L

OUT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../packages/client/public/models/rooms/bar'))
F = FLOOR; H = lambda h: F + h
W, D, C = 3.25, 4.25, 2.62  # half width, half depth, ceiling height
R = random.Random(7)

def mats():
    g = {}
    dk, lt = (.050, .019, .009), (.175, .072, .030)
    g['wain'] = wood('wain', dk, lt, 'y', (.28, .5), .35); g['wainx'] = wood('wainx', dk, lt, 'x', (.28, .5), .35); g['wainz'] = wood('wainz', dk, lt, 'z', (.28, .5), .35)
    g['bar'] = wood('bartop', (.06, .022, .009), (.20, .083, .032), 'x', (.12, .32), .8)
    g['stool'] = wood('stool', (.07, .028, .012), (.22, .098, .042), 'y', (.3, .5), .3)
    g['floor'] = pbr('floor', 'floor.walnut', 2.3, (0, 0, math.pi / 2), tint=(1.0, .74, .56), gain=1.35, rough=(.12, .5), bump=.9, dist=.006, jitter=False)
    g['plaster'] = pbr('plaster', 'wall.plaster-clay', 1.7, tint=(.98, .84, .66), gain=1.0, rough=(.7, .95), bump=.5, jitter=False)
    m = g['plaster']; v = m.pos(jitter=False); n = m.noise(1.3, 6, .7, v); m.set(color=m.mix(m.ramp(n, (.42, 0.), (.68, .7)), m.col, (.05, .032, .018)))
    g['ceil'] = plain('ceil', (.10, .075, .052), .9, grime=.7)
    g['black'] = plain('black', (.012, .011, .010), .42, grime=.2); g['steel'] = plain('steel', (.62, .61, .58), .22, 1, .3); g['brass'] = plain('brass', (.70, .46, .16), .24, 1, .45); g['iron'] = plain('iron', (.05, .048, .045), .5, .8, .4)
    g['red'] = plain('redvinyl', (.16, .012, .012), .35, grime=.4, coat=.2); g['cream'] = plain('cream', (.72, .62, .44), .6, grime=.35); g['paper'] = plain('paper', (.62, .56, .42), .85, grime=.3); g['rubber'] = plain('rubber', (.015, .015, .016), .7)
    g['mirror'] = M('mirror', color=(.62, .60, .56), metal=1, rough=.05)
    g['clear'] = glass('clear', (.96, .98, .97)); g['beer'] = M('beer', color=(.95, .52, .09), trans=.92, rough=.05, ior=1.33); g['foam'] = M('foam', color=(.93, .88, .76), rough=.8, sss=.3); g['stout'] = plain('stout', (.02, .008, .004), .1)
    for k, c in dict(gb=(.42, .16, .03), gg=(.06, .30, .08), gd=(.05, .10, .05), gc=(.93, .95, .93), ga=(.85, .42, .08), gr=(.5, .05, .03), gu=(.35, .55, .70)).items(): g[k] = glass(k, c, .015)
    for k, c in dict(l1=(.78, .72, .58), l2=(.55, .10, .07), l3=(.08, .13, .10), l4=(.70, .52, .20), l5=(.07, .08, .14)).items(): g[k] = plain(k, c, .7, grime=.15)
    g['street'] = picture('street', '/tmp/crok-rooms-a/street_blur.png', emit=.8)
    g['boat'] = picture('boat', TEX + '/pic_boat.png', .25, .75); g['dog'] = picture('dog', TEX + '/pic_dog.png', .25, .7)
    g['slate'] = plain('slate', (.025, .030, .028), .8, grime=.5); g['chalk'] = plain('chalk', (.7, .7, .66), .95)
    return g

# ------------------------------------------------------------------ parts
def panels(x0, x1, z, face, g, h=1.18, along='x', cols=None):
    """raised and fielded wainscot on a wall. face = +1/-1 direction it looks. along x or z."""
    n = cols or max(1, round(abs(x1 - x0) / .46)); w = (x1 - x0) / n
    def bx(a0, a1, y0, y1, d0, d1, mat, bev=.003):
        q = [z + face * d0, z + face * d1]
        return span(a0, a1, y0, y1, *q, mat, bev) if along == 'x' else span(*q, y0, y1, a0, a1, mat, bev)
    hz = g['wainx'] if along == 'x' else g['wainz']
    bx(x0, x1, F, H(h), 0, .012, g['wain']); bx(x0, x1, F, H(.15), .012, .034, hz, .006); bx(x0, x1, H(.15), H(.235), .012, .026, hz); bx(x0, x1, H(h - .10), H(h), .012, .026, hz)
    bx(x0, x1, H(h), H(h + .035), 0, .062, hz, .010); bx(x0, x1, H(h - .03), H(h), .012, .042, hz, .010)
    for i in range(n + 1):
        c = x0 + i * w; bx(max(x0, c - .042), min(x1, c + .042), H(.235), H(h - .10), .012, .026, g['wain'])
    for i in range(n):
        a = x0 + i * w + .075; b = x0 + (i + 1) * w - .075; bx(a, b, H(.268), H(h - .133), .012, .024, g['wain'], .010)

def frame(g, cx, cy, w, h, mat, z=None, x=None, face=1, wood_m='black', t=.028, depth=.022, layer=None, turn=0):
    """framed picture on a wall (z given) or side wall (x given), seen from inside the room"""
    def mk():
        for s in (-1, 1):
            box((t, h + 2 * t, depth), (s * (w + t) / 2, 0, depth / 2), g[wood_m], .004); box((w, t, depth), (0, s * (h + t) / 2, depth / 2), g[wood_m], .004)
        m = .035 if w > .25 else .018
        box((w, h, .004), (0, 0, .006), g['paper'], 0); quad(((-w / 2 + m, -h / 2 + m, .010), (w / 2 - m, -h / 2 + m, .010), (w / 2 - m, h / 2 - m, .010), (-w / 2 + m, h / 2 - m, .010)), g[mat] if isinstance(mat, str) else mat)
    old = Scene.layer; Scene.layer = layer or old
    if z is not None: r = group(mk, cx, cy, z, 0 if face > 0 else math.pi)
    else: r = group(mk, x, cy, cx, math.pi / 2 * face)
    Scene.layer = old; return r

BOTTLES = [
    [(0, 0), (.037, 0), (.0385, .008), (.0385, .19), (.034, .215), (.018, .245), (.0145, .26), (.0145, .305), (.016, .307), (.016, .315), (0, .315)],
    [(0, 0), (.041, 0), (.043, .01), (.043, .165), (.040, .185), (.019, .205), (.015, .22), (.015, .275), (.0175, .277), (.0175, .295), (0, .295)],
    [(0, 0), (.034, 0), (.036, .008), (.036, .21), (.030, .245), (.016, .285), (.0135, .30), (.0135, .335), (.0155, .337), (.0155, .35), (0, .35)],
    [(0, 0), (.047, 0), (.050, .012), (.049, .10), (.038, .15), (.018, .185), (.015, .20), (.015, .235), (.021, .237), (.021, .262), (0, .262)],
    [(0, 0), (.032, 0), (.033, .006), (.033, .23), (.026, .25), (.015, .262), (.015, .30), (.018, .302), (.018, .325), (0, .325)]]
def bottle(g, x, y, z, k=None, gl=None):
    k = R.randrange(5) if k is None else k; p = BOTTLES[k]; r = p[2][0]; gl = gl or R.choice(['gb', 'gb', 'gg', 'gd', 'gc', 'gc', 'ga', 'ga', 'gr', 'gu']); s = R.uniform(.94, 1.06); a = R.uniform(-.5, .5)
    o = lathe(p, (x, y, z), g[gl], 20, 'bottle', scale=s); top = p[-1][1] * s
    lathe([(0, 0), (.0168, 0), (.0168, .03), (.012, .034), (0, .034)], (x, y + top - .016, z), g[R.choice(['black', 'l4', 'l2', 'cream', 'steel'])], 14)
    h0, h1 = (.06, .15) if k != 3 else (.03, .085); lab = lathe([(r + .0006, h0), (r + .0006, h1)], (x, y, z), g[R.choice(['l1', 'l1', 'l3', 'l2', 'l5', 'l4'])], 20, scale=s, rot=(0, a, 0))
    if k != 3: lathe([(r + .0011, (h0 + h1) / 2 - .012), (r + .0011, (h0 + h1) / 2 + .012)], (x, y, z), g[R.choice(['l4', 'cream', 'l2'])], 20, scale=s)
    return o
def pint(g, x, y, z, fill=.8, beer='beer'):
    lathe([(0, 0), (.029, 0), (.0305, .004), (.036, .10), (.0405, .115), (.0395, .147), (.0385, .147), (.0385, .118), (.034, .10), (.0285, .012), (0, .012)], (x, y, z), g['clear'], 24, 'pint')
    if fill:
        t = .012 + .125 * fill; r = lambda h: .0278 + (h - .012) / .09 * .0055 if h < .102 else min(.0378, .0333 + (h - .102) / .014 * .0045)
        lathe([(0, .0125), (.0278, .0125), (r(t * .6), t * .6), (r(t), t), (0, t)], (x, y, z), g[beer], 24, 'beer'); lathe([(0, 0), (r(t), 0), (r(t) + .0006, .012), (r(t) * .9, .015), (0, .014)], (x, y + t, z), g['foam'], 24, 'foam')
def tumbler(g, x, y, z, h=.095, r=.036): lathe([(0, 0), (r * .86, 0), (r, h), (r - .002, h), (r * .82, .01), (0, .01)], (x, y, z), g['clear'], 20, 'glass')
def stool(g, x, z, turn=0, h=.74):
    def mk():
        lathe([(0, 0), (.155, 0), (.172, .012), (.176, .026), (.165, .040), (.10, .036), (0, .032)], (0, H(h - .04), 0), g['stool'], 36, 'seat')
        for a in range(4):
            t = a * math.pi / 2 + math.pi / 4; q = lambda r, y: (r * math.cos(t), y, r * math.sin(t)); tube([q(.115, H(h - .035)), q(.205, F)], .0165, g['stool'], smooth=False)
            for hh, rr in ((.24, .177), (.42, .154)):
                t2 = t + math.pi / 2; r1 = rr + (.0 if hh < .3 else 0); tube([(r1 * math.cos(t), H(hh + (.04 if a % 2 else 0)), r1 * math.sin(t)), (r1 * math.cos(t2), H(hh + (.04 if a % 2 else 0)), r1 * math.sin(t2))], .0105, g['stool'], smooth=False)
    return group(mk, x, 0, z, turn)
def chair(g, x, z, turn=0, mat='stool'):
    """bar chair; sitter looks to -z when turn = 0"""
    m = g[mat]
    def mk():
        box((.43, .028, .42), (0, H(.445), 0), m, .012)
        for sx in (-1, 1):
            tube([(sx * .18, H(.44), -.17), (sx * .195, F, -.195)], .018, m, smooth=False); tube([(sx * .175, F, .235), (sx * .18, H(.44), .185), (sx * .175, H(.70), .205), (sx * .165, H(.90), .255)], .017, m)
            tube([(sx * .187, H(.2), -.185), (sx * .178, H(.2), .21)], .010, m, smooth=False)
        tube([(-.187, H(.26), -.182), (.187, H(.26), -.182)], .010, m, smooth=False)
        extrude([(-.215, H(.80)), (.215, H(.80)), (.205, H(.92)), (.10, H(.945)), (-.10, H(.945)), (-.205, H(.92))], .024, (0, 0, .235), m, 'z', .006)
        for i in range(5): box((.034, .36, .012), ((i - 2) * .068, H(.63), .205), m, .004, rot=(.10, 0, 0))
    return group(mk, x, 0, z, turn)
def neon(g, pts, col, s=9, r=.0075, cyclic=False):
    o = tube(pts, r, glow('neon', col, s * .55), 'neon', cyclic=cyclic, layer='neon'); o.data.resolution_u = 10; return o
def round_table(g, x, z, r=.36, h=.74):
    lathe([(0, 0), (r - .02, 0), (r, .010), (r, .026), (r - .012, .034), (0, .034)], (x, H(h - .034), z), g['bar'], 56, 'rt'); lathe([(0, 0), (.21, 0), (.215, .018), (.06, .05), (.035, .09), (.030, h - .10), (.075, h - .05), (.09, h - .034), (0, h - .034)], (x, F, z), g['iron'], 32, 'rtb')
def pendant(g, x, y, z, r=.15, watts=75, col=(1, .68, .38)):
    lathe([(.022, .115), (.03, .105), (.075, .085), (r * .93, .03), (r, 0), (r - .003, 0), (r * .92, .026), (.07, .078), (.02, .10)], (x, y, z), g['shade'], 40, 'shade'); lathe([(0, 0), (.028, .02), (.030, .04), (.014, .075), (0, .08)], (x, y + .012, z), g['bulb'], 16, 'bulb')
    tube([(x, y + .11, z), (x, H(C), z)], .0035, g['black'], smooth=False); point((x, y - .015, z), col, watts, .035)

def build():
    s = reset(); g = mats(); g['shade'] = M('shade', color=(.022, .05, .035), rough=.25, coat=.5); g['bulb'] = glow('bulb', (1, .60, .26), 26)
    Scene.layer = 'shell'
    for sd in (-1, 1):
        span(-W, W, F - .02, F, 0, sd * D, g['floor'], 0); span(-W, W, H(C), H(C) + .02, 0, sd * D, g['ceil'], 0)
        for x in (-1, 1): span(x * W, x * (W + .05), F, H(C), 0, sd * D, g['plaster'], 0); panels(*sorted((0, sd * D)), x * W, -x, g, along='z')
        for zz in (.9, 2.35, 3.75): span(-W, W, H(C - .16), H(C), sd * zz - .07, sd * zz + .07, g['wainx'], .008)
    # ---- back wall (-z): bar niche on the left, window on the right
    X0, X1, Y0, Y1 = .42, 2.92, H(.98), H(2.32)
    def wall_with_window(z, sd):
        a, b = X0, X1
        if sd > 0: a, b = -2.75, -.75
        span(-W, a, F, H(C), z, z + sd * .06, g['plaster'], 0); span(b, W, F, H(C), z, z + sd * .06, g['plaster'], 0); span(a, b, F, Y0, z, z + sd * .06, g['plaster'], 0); span(a, b, Y1, H(C), z, z + sd * .06, g['plaster'], 0)
        panels(-W, W, z, -sd, g, h=.94)
        t = .065; z0, z1 = z - sd * .045, z + sd * .07
        for q in (a, b): span(q - t / 2, q + t / 2, Y0 - .03, Y1 + .03, z0, z1, g['wain'], .008)
        for q in (Y0, Y1): span(a - t, b + t, q - t / 2, q + t / 2, z0 - sd * (.05 if q == Y0 else .012), z1, g['wainx'], .008)
        k = 2; ty = Y1 - .36
        for i in range(1, k + 0): span(a + (b - a) * i / k - .022, a + (b - a) * i / k + .022, Y0, Y1, z - sd * .01, z1, g['black'], .004)
        span(a, b, ty - .018, ty + .018, z - sd * .01, z1, g['black'], .004)
        gz = z + sd * .035; o = quad(((a, Y0, gz), (b, Y0, gz), (b, Y1, gz), (a, Y1, gz)) if sd < 0 else ((b, Y0, gz), (a, Y0, gz), (a, Y1, gz), (b, Y1, gz)), g['street']); o['skip'] = 1; o['side'] = sd
        area(((a + b) / 2, (Y0 + Y1) / 2, z - sd * .02), ((a + b) / 2, .3, 0), (b - a, Y1 - Y0), (.45, .55, .85), 5)
    wall_with_window(-D, -1); wall_with_window(D, 1)

    # ================================================= near half: the bar
    Scene.layer = 'big'
    bx0, bx1, zf, zb = -W, -.60, -2.42, -2.98; top = 1.07
    span(bx0, bx1 - .05, F, H(top - .05), zf - .03, zb + .03, g['wain'], .004); panels(bx0, bx1 - .05, zf - .03, 1, g, h=.985, cols=5)
    span(bx1 - .052, bx1 - .02, F, H(top - .05), zf - .02, zb + .02, g['wain'], .006)
    t = [(zf + .16, H(top)), (zf + .185, H(top - .010)), (zf + .195, H(top - .028)), (zf + .185, H(top - .046)), (zf + .165, H(top - .055)), (zb - .02, H(top - .055)), (zb - .03, H(top - .045)), (zb - .03, H(top - .008)), (zb - .02, H(top))]
    extrude(t, bx1 - bx0, ((bx0 + bx1) / 2, 0, 0), g['bar'], 'x', .003, smooth=False)
    tube([(bx0, H(.2), zf + .14), (bx1 - .1, H(.2), zf + .14)], .021, g['brass'], smooth=False)
    for x in (-2.9, -2.0, -1.05): tube([(x, H(.2), zf + .14), (x, H(.2), zf - .02)], .012, g['brass'], smooth=False); lathe([(0, 0), (.03, 0), (.03, .012), (0, .012)], (x, H(.2), zf - .005), g['brass'], 20, rot=(math.pi / 2, 0, 0))
    # back bar
    z = -D; q0, q1 = -W, -.55
    span(q0, q1, F, H(.93), z, z + .46, g['wain'], .004); panels(q0, q1, z + .46, 1, g, h=.88, cols=5); span(q0, q1 + .02, H(.93), H(.975), z, z + .50, g['bar'], .01)
    for x in (q0 + .07, -1.94, q1 - .07):
        span(x - .065, x + .065, H(.975), H(2.22), z, z + .30, g['wain'], .008)
        for i in range(4): span(x - .042 + i * .024, x - .030 + i * .024, H(1.08), H(2.08), z + .30, z + .306, g['wain'], .003)
        span(x - .08, x + .08, H(2.10), H(2.16), z, z + .32, g['wainx'], .01); span(x - .08, x + .08, H(.975), H(1.05), z, z + .32, g['wainx'], .01)
    span(q0, q1 + .03, H(2.22), H(2.34), z, z + .36, g['wainx'], .012); span(q0, q1 + .06, H(2.34), H(2.385), z, z + .42, g['wainx'], .016)
    for a, b in ((q0 + .13, -2.0), (-1.88, q1 - .13)):
        span(a, b, H(1.0), H(2.2), z + .002, z + .012, g['mirror'], 0)
        for hh in (1.32, 1.68): span(a, b, H(hh), H(hh + .022), z + .012, z + .20, g['bar'], .004)
        for hh in (1.31, 1.67, 2.19): area(((a + b) / 2, H(hh), z + .15), ((a + b) / 2, F, z + .10), (b - a - .06, .015), (1, .62, .30), 2.6)
    # sink side: till, taps
    Scene.layer = 'small'
    for a, b in ((q0 + .17, -2.04), (-1.84, q1 - .17)):
        for hh, dep in ((.975, .20), (.975, .30), (1.342, .10), (1.702, .10)):
            x = a + R.uniform(0, .03)
            while x < b:
                if hh < 1 and dep > .25 and R.random() < .55: x += .09; continue
                bottle(g, x, H(hh), z + dep + R.uniform(-.018, .018)); x += R.uniform(.078, .104)
    # tap tower
    tx, tz = -3.0, -2.78
    lathe([(0, 0), (.06, 0), (.062, .012), (.034, .03), (.032, .26), (.03, .27), (0, .27)], (tx, H(top), tz), g['brass'], 28); tube([(tx - .17, H(top + .285), tz), (tx + .17, H(top + .285), tz)], .034, g['brass'], smooth=False)
    for i, c in enumerate(('cream', 'l2', 'black')):
        x = tx + (i - 1) * .11; tube([(x, H(top + .285), tz - .03), (x, H(top + .285), tz - .075), (x, H(top + .255), tz - .085), (x, H(top + .21), tz - .085)], .008, g['steel']); lathe([(0, 0), (.008, 0), (.010, .03), (.019, .06), (.021, .13), (.013, .155), (0, .16)], (x, H(top + .315), tz - .02), g[c], 18, rot=(.12, 0, 0))
    box((.36, .012, .15), (tx, H(top + .006), tz - .09), g['steel'], .004)
    for i in range(6): tumbler(g, -1.78 + (i % 3) * .078, H(top) + (i // 3) * .0, -2.90 + (i // 3) * .078, .10, .034)
    box((.52, .007, .22), (-1.35, H(top + .0035), -2.88), g['rubber'], .003)
    lathe([(0, 0), (.05, 0), (.052, .12), (.047, .13), (0, .13)], (-1.05, H(top), -2.86), g['clear'], 24); lathe([(0, .005), (.046, .005), (.046, .10), (0, .10)], (-1.05, H(top), -2.86), g['gg'], 20)
    box((.12, .10, .12), (-.95, H(top + .05), -2.70), g['steel'], .006); box((.105, .02, .105), (-.95, H(top + .11), -2.70), g['cream'], .004)
    for x, zz in ((-1.28, -2.40), (-2.16, -2.56), (-2.75, -2.45)): lathe([(0, 0), (.047, 0), (.047, .004), (0, .004)], (x, H(top), zz), g['paper'], 28)
    pint(g, -2.75, H(top + .004), -2.45, .45)
    # till
    box((.30, .22, .26), (-2.35, H(.975 + .11), z + .34), g['black'], .015); box((.24, .15, .012), (-2.35, H(1.30), z + .36), g['black'], .006, rot=(-.35, 0, 0)); box((.21, .125, .002), (-2.35, H(1.302), z + .3685), glow('scr', (.25, .55, .5), .6), 0, rot=(-.35, 0, 0))
    stool(g, -2.55, -1.98, .3); stool(g, -1.04, -1.93, .1)
    # neon on the bar mirror and in the window
    zz = z + .33
    neon(g, [(-1.80, H(1.94), zz), (-1.68, H(2.05), zz), (-1.55, H(1.93), zz), (-1.42, H(2.05), zz), (-1.29, H(1.93), zz), (-1.17, H(2.03), zz)], (1, .07, .035), 8)
    neon(g, [(-1.70, H(1.84), zz), (-1.56, H(1.90), zz), (-1.44, H(1.82), zz), (-1.30, H(1.88), zz)], (.06, .22, 1), 9)
    for a in (0, 1): neon(g, [(-1.05 + a * .11 + .062 * math.cos(t), H(1.93) + .085 * math.sin(t), zz) for t in [i * math.tau / 10 for i in range(10)]], (1, .42, .06), 6, cyclic=True)
    zz = -D + .10
    neon(g, [(.88, H(1.62), zz), (1.02, H(1.72), zz), (1.16, H(1.60), zz), (1.30, H(1.70), zz), (1.42, H(1.62), zz)], (1, .06, .04), 8); neon(g, [(.90, H(1.48), zz), (1.03, H(1.56), zz), (1.16, H(1.46), zz), (1.30, H(1.55), zz)], (.05, .25, 1), 9)
    neon(g, [(1.50 + .07 * math.cos(t), H(1.62) + .07 * math.sin(t), zz) for t in [i * math.tau / 10 for i in range(10)]], (1, .45, .07), 6, cyclic=True)
    for x in (.95, 1.45): tube([(x, H(1.72), zz), (x, Y1, zz)], .0015, g['black'], smooth=False)
    point((1.2, H(1.6), zz + .1), (1, .12, .10), 1.6, .1); point((-1.4, H(1.95), z + .5), (1, .14, .08), 2.2, .15)
    # right side: window ledge, two small tables, chairs, pictures
    Scene.layer = 'big'
    span(.30, W, H(1.02), H(1.055), -D, -D + .30, g['bar'], .010)
    for x in (.45, 1.7, 2.95): extrude([(-D, H(1.02)), (-D + .24, H(1.02)), (-D + .02, H(.78)), (-D, H(.78))], .035, (x, 0, 0), g['wain'], 'x', .004)
    Scene.layer = 'small'
    stool(g, .62, -3.62, .5); stool(g, 2.62, -3.66, .2)
    for x, k in ((.80, 1), (2.35, 4), (2.46, 0)): bottle(g, x, H(1.055), -D + .16, k, 'gb')
    lathe([(0, 0), (.032, 0), (.036, .055), (.033, .055), (.030, .006), (0, .006)], (2.05, H(1.055), -D + .15), g['clear'], 20); lathe([(0, 0), (.028, 0), (.028, .02), (0, .02)], (2.05, H(1.062), -D + .15), glow('cand', (1, .42, .10), 5), 16); point((2.05, H(1.16), -D + .15), (1, .45, .14), .5, .02)
    round_table(g, 1.75, -2.42); chair(g, 1.75, -3.02, math.pi)  # the sleeper sits here looking to +z
    pint(g, 1.60, H(.74), -2.42, .55); lathe([(0, 0), (.047, 0), (.047, .004), (0, .004)], (1.90, H(.74), -2.36), g['paper'], 28); bottle(g, 1.98, H(.74), -2.50, 1, 'gb')
    lathe([(0, 0), (.034, 0), (.038, .055), (.035, .055), (.031, .006), (0, .006)], (1.76, H(.74), -2.26), g['gr'], 20); lathe([(0, 0), (.028, 0), (.028, .02), (0, .02)], (1.76, H(.747), -2.26), glow('cand2', (1, .42, .10), 7), 16); point((1.76, H(.86), -2.26), (1, .45, .14), .9, .02)
    chair(g, 2.42, -2.35, math.pi / 2 - .3)
    for (c, y, w, h, m) in ((-1.35, 1.62, .34, .26, 'boat'), (-2.02, 1.66, .26, .34, 'dog'), (-3.15, 1.62, .38, .28, 'boat')): frame(g, c, H(y), w, h, m, x=W - .003, face=-1)
    for (c, y, w, h, m) in ((-1.15, 1.70, .28, .36, 'dog'), (-1.75, 1.66, .36, .27, 'boat')): frame(g, c, H(y), w, h, m, x=-W + .003, face=1)
    Scene.layer = 'small'
    pendant(g, -2.45, H(1.86), -2.66); pendant(g, -1.22, H(1.86), -2.66); pendant(g, 1.75, H(1.92), -2.50, watts=60)

    # ================================================= far half: darts, second window, jukebox
    Scene.layer = 'big'
    dz, dy, dx = 3.38, H(1.73), W - .012
    span(dx - .018, dx, dy - .42, dy + .42, dz - .33, dz + .33, g['wainz'], .006)
    for s_ in (-1, 1): span(dx - .10, dx - .018, dy - .33, dy + .33, dz + s_ * .29 - .012, dz + s_ * .29 + .012, g['wain'], .004); span(dx - .10, dx - .018, dy + s_ * .33 - .012, dy + s_ * .33 + .012, dz - .30, dz + .30, g['wainz'], .004)
    # open doors with slates
    for s_ in (-1, 1): box((.03, .66, .30), (dx - .13, dy, dz + s_ * .445), g['wain'], .006, rot=(0, s_ * .25, 0)); box((.004, .54, .23), (dx - .150, dy, dz + s_ * .441), g['slate'], .001, rot=(0, s_ * .25, 0))
    # board
    bk, wh, rd, gn = plain('dk', (.018, .017, .016), .9), plain('dw', (.62, .54, .38), .9, grime=.35), plain('dr', (.40, .025, .02), .85), plain('dg', (.02, .17, .06), .85)
    lathe([(0, 0), (.225, 0), (.225, .036), (0, .036)], (dx - .02, dy, dz), bk, 60, rot=(0, 0, math.pi / 2)); fx = dx - .0575
    rings = [(.0159, .099, (bk, wh)), (.099, .107, (rd, gn)), (.107, .162, (bk, wh)), (.162, .170, (rd, gn))]
    for r0, r1, ms in rings:
        for i in range(20):
            a0 = (i - .5) * math.tau / 20; pts = [(r0, a0), (r1, a0), (r1, a0 + math.tau / 40), (r1, a0 + math.tau / 20), (r0, a0 + math.tau / 20), (r0, a0 + math.tau / 40)]
            bm = bmesh.new(); bm.faces.new([bm.verts.new(P(fx, dy + r * math.cos(a), dz + r * math.sin(a))) for r, a in pts]); L._finish(bm, ms[i % 2], 'seg')
    for r, m, k in ((.0159, gn, 0), (.00635, rd, .001)): lathe([(0, 0), (r, 0)], (fx - k, dy, dz), m, 20, rot=(0, 0, math.pi / 2))
    for r in (.0159, .099, .107, .162, .170, .2): tube([(fx - .001, dy + r * math.cos(t), dz + r * math.sin(t)) for t in [i * math.tau / 24 for i in range(24)]], .0007, g['steel'], cyclic=True, res=1)
    for i in range(20):
        a = (i + .5) * math.tau / 20; tube([(fx - .001, dy + r * math.cos(a), dz + r * math.sin(a)) for r in (.0159, .170)], .0007, g['steel'], smooth=False, res=1)
    # picture light for the board
    tube([(dx, dy + .56, dz), (dx - .22, dy + .62, dz), (dx - .30, dy + .58, dz)], .007, g['brass']); tube([(dx - .30, dy + .575, dz - .16), (dx - .30, dy + .575, dz + .16)], .026, g['brass'], smooth=False); area((dx - .28, dy + .545, dz), (dx, dy, dz), (.28, .02), (1, .74, .45), 9)
    box((2.35, .006, .62), (dx - 1.18, F + .004, dz), g['rubber'], .002)
    # ledge along the darts wall and back wall
    span(-.55, W - .7, H(1.02), H(1.05), D - .22, D, g['bar'], .008)
    # jukebox-like glowing cabinet, no words
    jx, jz = -2.88, 2.55
    arch = lambda r, n=14: [(r * math.cos(t), H(1.02) + r * math.sin(t)) for t in [i * math.pi / n for i in range(n + 1)]]
    def juke():
        extrude([(.38, F)] + arch(.38) + [(-.38, F)], .42, (0, 0, 0), g['wain'], 'z', .012)
        for r, c, s_ in ((.345, (1, .30, .05), 2.2), (.305, (.9, .05, .10), 1.6)): tube([(r, H(.18), .225)] + [(a, b, .225) for a, b in arch(r)] + [(-r, H(.18), .225)], .017, glow('jk', c, s_), 'jt')
        extrude([(.27, H(.62))] + arch(.27) + [(-.27, H(.62))], .01, (0, 0, .213), glow('jw', (1, .42, .10), .22), 'z', 0)
        for i in range(9): box((.05, .02, .012), (-.22 + i * .055, H(.60), .222), g['cream'], .003)
        for i in range(7): box((.012, .34, .010), (-.18 + i * .06, H(.36), .220), g['brass'], .003)
        lathe([(0, 0), (.14, 0), (.142, .006), (0, .006)], (0, H(1.02), .222), g['black'], 36, rot=(math.pi / 2, 0, 0)); lathe([(0, 0), (.045, 0), (.045, .003), (0, .003)], (0, H(1.02), .229), g['l2'], 24, rot=(math.pi / 2, 0, 0))
    group(juke, jx, 0, jz, math.pi / 2); point((jx + .5, H(.9), jz), (1, .30, .10), 2.4, .15)
    # bench under the window
    span(-2.7, -.8, F, H(.40), D - .50, D - .05, g['wain'], .006); span(-2.7, -.8, H(.40), H(.48), D - .52, D - .03, g['red'], .03, seg=4); span(-2.7, -.8, H(.50), H(.90), D - .14, D - .03, g['red'], .03, seg=4)
    Scene.layer = 'small'
    for x in (.15, 1.55): stool(g, x, 3.72, x)
    round_table(g, -1.75, 3.10); chair(g, -1.75, 2.45, math.pi + .15); chair(g, -1.05, 2.95, -math.pi / 2 - math.pi + .3)
    pint(g, -1.66, H(.74), 3.02, .25); pint(g, -1.92, H(.74), 3.16, .9, 'stout')
    for x, k in ((.02, 0), (.12, 1), (2.05, 4)): bottle(g, x, H(1.05), D - .10, k, 'gb')
    pint(g, .62, H(1.05), D - .12, .5); pint(g, 1.42, H(1.05), D - .13, .85)
    Scene.layer = 'big'
    span(.14, .27, F, H(2.03), 3.31, 3.45, g['wain'], .008); span(.10, W, H(2.03), H(2.19), 3.30, 3.46, g['wainx'], .008); extrude([(.27, H(2.03)), (.55, H(2.03)), (.27, H(1.75))], .07, (0, 0, 3.38), g['wain'], 'z', .005)
    Scene.layer = 'small'
    for a_, b_, y_, p_ in ((3.02, W - .004, 1.50, .15), (3.80, W - .004, 1.98, -.2), (3.55, W - .004, 1.28, .1)):
        for o in glb('/tmp/crok-rooms-a/raw_props/dart.glb', (b_, H(y_), a_), -math.pi / 2 + p_): pass
    for (c, y, w, h, m) in ((1.35, 1.62, .34, .26, 'boat'), (2.0, 1.66, .26, .34, 'dog')): frame(g, c, H(y), w, h, m, x=W - .003, face=-1)
    for (c, y, w, h, m) in ((1.25, 1.66, .28, .36, 'dog'),): frame(g, c, H(y), w, h, m, x=-W + .003, face=1)
    # coats on hooks
    span(2.15, 2.75, H(1.72), H(1.80), D - .02, D, g['wainx'], .006)
    for i, c in enumerate(((.03, .035, .05), (.10, .055, .03))):
        x = 2.28 + i * .32; tube([(x, H(1.76), D - .02), (x, H(1.75), D - .08), (x, H(1.79), D - .10)], .006, g['brass']); m = plain('coat%d' % i, c, .95, sheen=.4)
        rr = random.Random(i); bm = bmesh.new(); rows = []; prof = [(1.02, .035), (.99, .07), (.955, .135), (.90, .165), (.75, .150), (.55, .155), (.30, .175), (.05, .195), (.0, .19)]
        for h_, rad in prof:
            row = []
            for k in range(56):
                t = k * math.tau / 56; f_ = 1 + (1 - h_) * (.16 * math.sin(t * 7 + i) + .10 * math.sin(t * 11 + 2 * i)); row.append(bm.verts.new(P(x + rad * f_ * math.cos(t), H(.72 + h_ - (.02 * math.sin(t * 3) if h_ < .1 else 0)), D - .11 + rad * .45 * f_ * math.sin(t))))
            rows.append(row)
        for a_, b_ in zip(rows, rows[1:]):
            for k in range(56): bm.faces.new((a_[k - 1], a_[k], b_[k], b_[k - 1]))
        L._finish(bm, m, 'coat', smooth=True, sub=1)
        for q in (-1, 1): tube([(x + q * .12, H(1.63), D - .13), (x + q * .185, H(1.52), D - .16), (x + q * .195, H(1.32), D - .17), (x + q * .18, H(1.12), D - .16), (x + q * .185, H(1.02), D - .155)], .050 - .004 * i, m)
        tube([(x - .06, H(1.70), D - .15), (x, H(1.66), D - .20), (x + .06, H(1.70), D - .15)], .022, m); tube([(x, H(1.66), D - .19), (x + .01, H(1.3), D - .195), (x, H(.76), D - .20)], .006, m)
    zz = D - .10
    neon(g, [(-2.30, H(1.55), zz), (-2.16, H(1.72), zz), (-2.02, H(1.55), zz), (-1.88, H(1.72), zz), (-1.74, H(1.55), zz)], (.10, .9, .35), 5); neon(g, [(-1.45 + .10 * math.cos(t), H(1.62) + .10 * math.sin(t), zz) for t in [i * math.tau / 10 for i in range(10)]], (1, .10, .30), 7, cyclic=True)
    point((-1.8, H(1.6), zz - .12), (.6, .3, .3), 1.4, .1); pendant(g, -1.75, H(1.80), 3.10, watts=60); pendant(g, .6, H(1.95), 2.9, watts=70)

    # wall lamps, and a strip under the bar top that washes the panelling
    Scene.layer = 'small'
    for sx in (-1, 1):
        for zz_ in ((-2.52, 2.05) if sx > 0 else (-1.45, 1.75)):
            x = sx * W; lathe([(0, 0), (.045, 0), (.04, .015), (0, .018)], (x, H(1.62), zz_), g['brass'], 24, rot=(0, 0, sx * math.pi / 2)); tube([(x, H(1.62), zz_), (x - sx * .09, H(1.60), zz_), (x - sx * .11, H(1.66), zz_)], .007, g['brass'])
            lathe([(.038, 0), (.052, .03), (.062, .09), (.0605, .09), (.050, .03), (.036, 0)], (x - sx * .11, H(1.67), zz_), glow('scn', (1, .52, .22), 3.2), 28); point((x - sx * .16, H(1.80), zz_), (1, .66, .36), 30, .05)
    area(((bx0 + bx1) / 2, H(.995), zf + .10), ((bx0 + bx1) / 2, F, zf + .04), (2.3, .03), (1, .60, .28), 16); area((.95, H(1.99), 3.18), (1.2, F, 3.3), (.9, .1), (1, .68, .38), 14)

    # ================================================= centre: stand-ins for what the browser draws live
    Scene.layer = 'table'
    span(-.55, .55, -.052 - .04, -.052, -.55, .55, g['bar'], .006); lathe([(0, 0), (.40, 0), (.40, .05), (0, .05)], (0, -.052, 0), plain('b', (.50, .28, .11), .35), 60)
    for x in (-.48, .48):
        for zz in (-.48, .48): span(x - .035, x + .035, F, -.092, zz - .035, zz + .035, g['wain'], .004)
    chair(g, 0, .85); chair(g, 0, -.85, math.pi)
    spot((0, 1.02, 0), (0, -.05, 0), (1, .70, .42), 85, 118, .5, .05); point((0, 1.15, 0), (1, .62, .30), 5, .1)
    crowd('bar')
    # two soft fills so the corners never go to pure black
    area((0, H(C - .05), -2.2), (0, F, -2.2), (4.4, 2.8), (1, .75, .52), 62); area((0, H(C - .05), 2.2), (0, F, 2.2), (4.4, 2.8), (1, .75, .52), 62)
    return g

LAYERS = ('shell', 'big', 'small', 'neon')
if __name__ == '__main__':
    a = sys.argv[1:]; build(); cmd = a[0]
    if cmd == 'preview':
        for v in (a[1] if len(a) > 1 else 'near,far').split(','): preview(f'/tmp/crok-rooms-a/bar_{v}.jpg', -1 if v == 'near' else 1, int(a[2]) if len(a) > 2 else 960, int(a[3]) if len(a) > 3 else 24, hide=())
    elif cmd == 'half': pass
    elif cmd == 'export': os.makedirs(OUT, exist_ok=True); export('/tmp/crok-rooms-a/bar_raw.glb', LAYERS)
    elif cmd == 'render':  # render [near|far|both] [layers|all] [width] [spp]
        os.makedirs(OUT, exist_ok=True); w = a[1] if len(a) > 1 else 'both'; ly = None if len(a) < 3 or a[2] == 'all' else a[2].split(',')
        for n, sd in (('near', -1), ('far', 1)):
            if w in (n, 'both'): render_half(OUT, sd, LAYERS, int(a[3]) if len(a) > 3 else 2048, int(a[4]) if len(a) > 4 else 28, only=ly, post=len(a) > 5)
    elif cmd == 'probes':
        capture(OUT); json.dump({k: ambient_cube((x, H(1.2), z)) for k, (x, z) in dict(bartender=(-2.4, -3.4), customer=(-1.04, -1.93), sleeper=(1.75, -2.8), darter=(1.0, 3.2), table=(0, 1.0)).items()}, open(OUT + '/probes.json', 'w'))
