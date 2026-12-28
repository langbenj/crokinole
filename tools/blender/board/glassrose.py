"""The leaded rose of the 'glass' board: came paths, one colour per hand-cut piece, streaks, ripples and bubbles.

Plan views, GEXT metres square, centred on the hole (right = +x, down = +z). Polar angles run from +z towards +x like BOARD.pegPhase.
The way each pane gets its own tone, streak direction and seeds follows the player's own Stained Glass Destruction Derby (see docs/CREDITS.md).
"""
import numpy as np
from numba import njit, prange
from scipy.ndimage import label, distance_transform_edt, gaussian_filter, center_of_mass
from woodlib import h3, vn, fbm, noise2, srgb

GEXT = .4176; GN = 4096; GP = GN/GEXT
LEAD_IN, LEAD_OUT = .0025, .0050              # range of the signed distance to the nearest lead edge that is kept
IN = .0254; R15, R10, HOLE = 4*IN, 8*IN, .6875*IN
D = np.pi/180; STEP = 22.5
MINOR, MAJOR = .00115, .00150                 # half widths of the lead

def pol(r, a): return np.array([r*np.sin(a*D), r*np.cos(a*D)])
def seg(a, b, n=14): t = np.linspace(0, 1, n)[:, None]; return a*(1-t)+b*t
def via(a, m, b, n=22):
    """A bent strip of lead from a to b that passes through m."""
    t = np.linspace(0, 1, n)[:, None]; c = 2*m-.5*(a+b); return a*(1-t)**2+2*c*t*(1-t)+b*t*t
def ring(r, a0=0, a1=360, n=None):
    a = np.linspace(a0, a1, n or max(8, int(abs(a1-a0)*.8)+2)); return np.stack([r*np.sin(a*D), r*np.cos(a*D)], 1)
def circle(c, r, n=40): a = np.linspace(0, 2*np.pi, n); return c+r*np.stack([np.sin(a), np.cos(a)], 1)
def cames():
    """[(points, half width)], and solder joints [(point, radius)]."""
    L, J = [], []
    def add(p, w=MINOR, ends=True):
        L.append((p, w))
        if ends: J.extend([(p[0], w*1.2), (p[-1], w*1.2)])
    r0, w = .0222, 13.2
    for k in range(8):
        A, P = k*45, k*45+22.5; c = pol(.1715, P)
        for s in (-1, 1):
            m = lambda r, a: pol(r, A+s*a); q = lambda r, a: pol(r, P+s*a)
            # the flower round the hole, red petals that point at the pegs, leaves that open to the ring
            add(via(m(.0300, 22.5), m(.0470, 13.5), pol(.0565, A)))
            add(via(pol(.0565, A), m(.0755, 13.6), pol(.0925, P if s > 0 else P-45)))
            add(via(pol(.0670, A), m(.0745, 6.2), m(.0850, 8.4))); add(seg(m(.0850, 8.4), m(R15, 8.8)))
            # great lights facing the players, the walls and the corners, with an almond in each
            add(seg(m(R15, w), m(.150, w)), MAJOR); add(via(m(.150, w), m(.1720, 9.0), pol(.1868, A)), MAJOR)
            add(via(pol(.1105, A), m(.1255, 4.7), m(.1440, 6.0))); add(via(m(.1440, 6.0), m(.1625, 4.4), pol(.1768, A)))
            add(seg(m(.1255, 4.7), m(.1195, w))); add(seg(m(.1440, 6.0), m(.1490, w)))
            # narrow lights on the pegs, each under a roundel
            add(via(pol(.1190, P), q(.1275, 3.5), q(.1395, 5.2))); add(via(q(.1395, 5.2), q(.1520, 3.7), pol(.1610, P)))
            add(seg(q(.1395, 5.2), q(.1370, 22.5-w))); add(seg(q(.1715, 3.5), q(.1720, 13.4)))
        add(seg(pol(r0, P), pol(.0300, P))); add(seg(pol(.0300, P), pol(.0925, P))); add(seg(pol(.0925, P), pol(R15, P)), MAJOR)
        add(seg(pol(.0565, A), pol(.0670, A))); add(seg(pol(.0850, A-8.4), pol(.0850, A+8.4)))
        add(seg(pol(R15, A), pol(.1105, A))); add(seg(pol(.1768, A), pol(.1868, A)))
        for r, a in ((.1255, 4.7), (.1625, 4.4)): add(seg(pol(r, A-a), pol(r, A+a)))
        add(seg(pol(R15, P), pol(.1190, P))); add(seg(pol(.1820, P), pol(.1868, P))); add(circle(c, .0105), MAJOR, False)
        for i in range(4): add(seg(c, c+.0105*pol(1, P+45+90*i), 6), .0009, i == 0)
    n = 72
    for i in range(n): add(seg(pol(.1868, i*360/n+2.5), pol(R10, i*360/n+2.5), 5))
    fixed = [(ring(.1868), MAJOR), (ring(R15), .0027), (ring(R10), .0030), (ring((HOLE+.0222)/2), (.0222-HOLE)/2)]
    pads = [(pol(R15, k*45+22.5), .0072) for k in range(8)]
    return L, J, fixed, pads

def warp(p):
    """Hand-cut: lines wander up to a millimetre, but not where they meet a ring."""
    r = np.hypot(p[:, 0], p[:, 1]); k = np.ones(len(p))
    for q in (.0222, R15, R10, .1868): k = np.minimum(k, np.abs(r-q)/.010)
    dx = np.array([fbm(a*62+3, b*62+9, 5, 2) for a, b in p]); dz = np.array([fbm(a*62+31, b*62+7, 6, 2) for a, b in p])
    return p+np.stack([dx, dz], 1)*.0021*np.clip(k, 0, 1)[:, None]

@njit(cache=True)
def draw(sd, pts, w):
    """Signed distance to a strip of half width w round a polyline."""
    H = sd.shape[0]; m = 62
    for k in range(len(pts)-1):
        ax, ay = pts[k]; bx, by = pts[k+1]; dx = bx-ax; dy = by-ay; l2 = dx*dx+dy*dy+1e-12
        for i in range(max(0, int(min(ay, by)-w-m)), min(H, int(max(ay, by)+w+m)+1)):
            for j in range(max(0, int(min(ax, bx)-w-m)), min(H, int(max(ax, bx)+w+m)+1)):
                t = min(1., max(0., ((j-ax)*dx+(i-ay)*dy)/l2)); d = np.sqrt((j-ax-t*dx)**2+(i-ay-t*dy)**2)-w
                if d < sd[i, j]: sd[i, j] = d

@njit(cache=True)
def blob(sd, x, y, r, k):
    """Melts a round of solder into the lead."""
    H = sd.shape[0]; m = int(r*2.4+4)
    for i in range(max(0, int(y)-m), min(H, int(y)+m+1)):
        for j in range(max(0, int(x)-m), min(H, int(x)+m+1)):
            d = np.sqrt((j-x)**2+(i-y)**2)-r; h = max(k-abs(d-sd[i, j]), 0.)/k; sd[i, j] = min(d, sd[i, j])-h*h*k*.25

COBALT = [(14,44,160),(8,30,128),(22,66,186),(16,52,150),(34,40,150),(20,84,190)]
AZURE = [(40,120,200),(58,140,206),(30,100,190)]
RUBY = [(168,10,22),(142,6,20),(190,20,24),(156,8,34)]
AMBER = [(232,146,20),(214,118,12),(240,170,44),(222,132,22)]
EMERALD = [(10,116,62),(6,92,52),(28,134,72),(8,104,78)]
VIOLET = [(70,24,124),(84,30,132)]
PALE = [(226,176,84),(232,184,98),(214,160,66)]

def pick(r, a, i, rng):
    """Colour family by place: warm in the middle, deep blue outside, so the two scoring rings never look alike."""
    d = (a+11.25) % 45-11.25; onP = abs(d-22.5) < 11.25; dA = d if d < 22.5 else d-45; dP = d-22.5; q = int(np.floor((a+22.5)/45))
    if r < R15:
        if r < .0520 and abs(dA) < 12: return AMBER if q % 2 else PALE
        if abs(dA) < 5 and r > .0670: return AMBER if r > .0855 else EMERALD
        if abs(dP) < 7.5 and r < .0800: return RUBY
        return COBALT if rng.random() < .8 else AZURE
    if r > .1885:
        k = int(np.floor((a-2.5)/5)) % 72; return [RUBY, COBALT, AMBER, COBALT, EMERALD, COBALT][k % 6] if k % 3 or rng.random() < .8 else PALE
    c = pol(r, a)-pol(.1715, np.floor(a/45)*45+22.5)
    if np.hypot(*c) < .0100: return AMBER if int(np.floor((np.degrees(np.arctan2(*c))-np.floor(a/45)*45)/90)) % 2 else RUBY
    if abs(dA) < 2.5 and .1110 < r < .1765: return RUBY if .1270 < r < .1610 else AMBER
    if abs(dP) < 1.5 and .1200 < r < .1600: return EMERALD
    if abs(dP) < 9.3 and r < .1500: return AZURE if r < .1370 else COBALT
    if abs(dA) < 13.2 and r < .1700: return COBALT
    return VIOLET if q % 2 else COBALT

@njit(cache=True, parallel=True)
def glaze(ids, sd, col, spin, out, rip, seeds):
    """Colour drawn out in streaks, thick and thin; ripples of the rolled sheet; bubbles, stretched the way it was pulled."""
    H = ids.shape[0]
    for i in prange(H):
        for j in range(H):
            k = ids[i, j]; x = j/GP; y = i/GP; c = np.cos(spin[k]); s = np.sin(spin[k]); u = (x*c+y*s)*1000; v = (-x*s+y*c)*1000; o = h3(k, 3, 1)*300
            st = fbm(u*.018+o, v*.21, 41, 4); cl = fbm(u*.06+o, v*.08+o, 42, 4); fine = vn(u*.05+o, v*1.1, 43); kind = h3(k, 7, 1)
            t = 1.+(.40+.5*max(0., kind-.6))*st+.36*cl+.05*fine                       # share of the light let through
            t = max(.2, t); wisp = max(0., st*1.5+cl*.8-.45)*(1.2 if kind > .72 else .22)
            for q in range(3):
                b = col[k, q]; out[i, j, q] = min(1., (b**(1.32-.32*t))*(.42+.58*t)*(1-min(.4, wisp))+min(.4, wisp)*(b*.4+.34)*.8)
            rip[i, j] = .42+.17*fbm(u*.055+o, v*.13, 44, 3)+.045*vn(u*.12+o, v*.62, 45)+.015*fbm(u*.6, v*.6, 46, 2)
    for i in prange(H):
        for j in range(H):
            if seeds[i, j] > 0: rip[i, j] = max(rip[i, j], .64+.36*seeds[i, j])

@njit(cache=True)
def bubbles(ids, spin, out, n, seed):
    np.random.seed(seed); H = ids.shape[0]
    for _ in range(n):
        x = np.random.random()*H; y = np.random.random()*H; k = ids[int(y), int(x)]
        if np.random.random() > .25+1.5*h3(k, 9, 2)**2: continue
        b = (.00011+.00042*np.random.random()**4)*GP; a = b*(1.2+2.6*np.random.random()**2); c = np.cos(spin[k]); s = np.sin(spin[k]); m = int(a+3); g = .5+.5*np.random.random()
        for i in range(max(0, int(y)-m), min(H, int(y)+m+1)):
            for j in range(max(0, int(x)-m), min(H, int(x)+m+1)):
                u = (j-x)*c+(i-y)*s; v = -(j-x)*s+(i-y)*c; q = (u/a)**2+(v/b)**2
                if q < 1: out[i, j] = max(out[i, j], g*np.sqrt(1-q))

def build():
    H = GN; px = lambda p: (np.asarray(p)*GP+H/2-.5); L, J, fixed, pads = cames(); sd = np.full((H, H), 60., np.float32)
    for p, w in L: draw(sd, px(warp(p)), w*GP)
    for p, w in fixed: draw(sd, px(p), w*GP)
    for p, r in pads: blob(sd, *px(p), r*GP, 14.)
    # pieces are what the lead leaves open
    lab, n = label(sd > 0); near = distance_transform_edt(lab == 0, return_distances=False, return_indices=True); ids = lab[near[0], near[1]].astype(np.int32)
    cm = np.array(center_of_mass(lab > 0, lab, np.arange(1, n+1))); area = np.bincount(lab.ravel())
    rng = np.random.default_rng(12); col = np.zeros((n+1, 3)); spin = rng.uniform(0, np.pi, n+1)
    for k in range(1, n+1):
        y, x = (cm[k-1]-H/2+.5)/GP; r = np.hypot(x, y); a = np.degrees(np.arctan2(x, y)) % 360
        if r > R10+.002 or area[k] > 3e6: continue
        fam = pick(r, a, k, rng); c = np.array(srgb(*fam[rng.integers(len(fam))]), np.float64).ravel(); col[k] = np.clip(c*rng.uniform(.78, 1.22), .0006, 1)
    joints = np.full((H, H), 60., np.float32)
    for p, r in J: q = px(warp(np.array([p])))[0]; r *= rng.uniform(.85, 1.2); blob(sd, *q, r*GP, 9.); blob(joints, *q, r*1.15*GP, 1e-3)
    for p, r in pads: blob(joints, *px(p), r*.96*GP, 1e-3)
    out = np.zeros((H, H, 3), np.float32); rip = np.zeros((H, H), np.float32); seeds = np.zeros((H, H), np.float32)
    bubbles(ids, spin, seeds, 8500, 5); glaze(ids, sd, col, spin, out, rip, seeds)
    # over the lead the ripple map says where the solder is, .5 .. 1
    tin = np.clip(.5-joints/6, 0, 1); lead = gaussian_filter((sd < 0).astype(np.float32), 1.2)
    dent = noise2(H, H, 150, 150, 71, 3)*.10+noise2(H, H, 420, 420, 72, 2)*.06
    rip = rip*(1-lead)+np.clip(.25+.55*gaussian_filter(tin, 3)+dent, 0, 1)*lead
    dist = (sd/GP+LEAD_IN)/(LEAD_IN+LEAD_OUT)
    print('  pieces', int((area[1:] < 3e6).sum()), 'smallest', np.sort(area)[:5]); return out, np.clip(dist, 0, 1), np.clip(rip, 0, 1)
