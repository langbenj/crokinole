"""Procedural timber, computed as solid wood rather than stretched noise.

Each board is a flat cut through a log: a pith line runs under it, growth rings are
cylinders round that line, and the ring figure on the face is the true intersection
of the two. Pores and rays are laid down one by one as strands in the wood's own
direction, denser in earlywood where the species calls for it.
All arrays are [v (across), u (along the grain)], sizes in metres.
"""
import numpy as np
from numba import njit, prange

@njit(cache=True, inline='always')
def h3(x, y, s):
    n = (x * 374761393 + y * 668265263 + s * 1274126177) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1103515245) & 0xFFFFFFFF
    n = ((n ^ (n >> 15)) * 2246822519) & 0xFFFFFFFF
    n ^= n >> 16
    return (n & 0xFFFFFF) / 16777215.0

@njit(cache=True)
def vn(x, y, s):
    """Smooth value noise, -1..1."""
    xi = int(np.floor(x)); yi = int(np.floor(y))
    fx = x - xi; fy = y - yi
    fx = fx*fx*fx*(fx*(fx*6-15)+10); fy = fy*fy*fy*(fy*(fy*6-15)+10)
    a = h3(xi, yi, s); b = h3(xi+1, yi, s); c = h3(xi, yi+1, s); d = h3(xi+1, yi+1, s)
    return 2*(a + (b-a)*fx + (c-a)*fy + (a-b-c+d)*fx*fy) - 1

@njit(cache=True)
def fbm(x, y, s, o):
    t = 0.0; a = 0.5
    for i in range(o):
        t += a*vn(x, y, s+i*17); x = x*2.03+11.3; y = y*2.03+7.7; a *= 0.5
    return t

@njit(cache=True, parallel=True)
def noise2(H, W, fv, fu, s, o):
    """fbm field; fv, fu = cycles across the whole array. Even-sided noise turns each octave so no grid shows."""
    out = np.empty((H, W), np.float32)
    if .5 < fv/fu*W/H < 2:
        for i in prange(H):
            for j in range(W):
                x = j/W*fu+s*3.17; y = i/H*fv+s*1.31; t = 0.0; a = .5
                for k in range(o):
                    x, y = .7986*x-.6018*y+5.3, .6018*x+.7986*y+9.1
                    t += a*vn(x, y, s+k*17); x *= 2.03; y *= 2.03; a *= .5
                out[i, j] = t
        return out
    for i in prange(H):
        for j in range(W):
            out[i, j] = fbm(j/W*fu + s*3.17, i/H*fv + s*1.31, s, o)
    return out

@njit(cache=True, parallel=True)
def rings(H, W, ppm, D, c, tilt, rw, wob, late, s, u0):
    """Returns ring profile (0 early .. 1 late), per-ring tone, fibre field."""
    prof = np.empty((H, W), np.float32); tone = np.empty((H, W), np.float32); fib = np.empty((H, W), np.float32)
    for i in prange(H):
        v = i/ppm
        for j in range(W):
            u = j/ppm + u0
            drift = 0.010*vn(u*1.7, 3.1, s+5) + 0.0025*vn(u*7, 9.4, s+6)     # the trunk is never straight
            depth = D + tilt*u + 0.006*vn(u*2.6, 1.7, s+7) + 0.002*vn(u*9, 5.5, s+8)
            vv = v - c + drift + wob*.6*fbm(u*6, v*28, s+9, 3)
            r = np.sqrt(vv*vv + depth*depth) + wob*0.35*vn(u*22, v*90, s+12)
            t = r/rw
            t += 0.55*vn(t*0.21, 0.3, s+13) + 0.42*vn(t*0.9, 0.7, s+14)      # good years and lean years
            k = int(np.floor(t)); f = t-k
            e = f**late
            if f > 0.93: e *= max(0.0, (1-f)/0.07)                           # abrupt end of the season
            prof[i, j] = e*(0.45+0.55*h3(k, 3, s))
            tone[i, j] = (h3(k, 9, s)-0.5)*(1-f)+(h3(k+1, 9, s)-0.5)*f
            fib[i, j] = 0.5*vn(vv*2600, u*26, s+21) + 0.3*vn(vv*5200, u*60, s+22) + 0.35*vn(vv*900, u*9, s+23)
    return prof, tone, fib

@njit(cache=True)
def strands(out, prof, n, ppm, lmin, lmax, wmin, wmax, amp, lo, s, skew):
    """n tapered dashes added into out. lo = chance of surviving in latewood (ring-porous timbers: small)."""
    H, W = out.shape
    np.random.seed(s)
    for _ in range(n):
        ci = np.random.random()*H; cj = np.random.random()*W
        p = prof[int(ci), int(cj)]
        if np.random.random() > lo + (1-lo)*max(0.0, 1-2.2*p): continue
        L = (lmin+(lmax-lmin)*np.random.random()**2)*ppm*0.5
        w = (wmin+(wmax-wmin)*np.random.random())*ppm*0.5
        a = amp*(0.4+0.6*np.random.random())
        if w < 0.6: a *= w/0.6; w = 0.6
        sl = skew + 0.012*np.random.normal()
        for j in range(max(0, int(cj-L)), min(W, int(cj+L)+2)):
            q = (j-cj)/L
            if q*q >= 1: continue
            taper = np.sqrt(1-q*q); yc = ci+sl*(j-cj)
            for i in range(max(0, int(yc-w*2.5)), min(H, int(yc+w*2.5)+2)):
                d = (i-yc)/(w*(0.4+0.6*taper))
                g = a*taper*np.exp(-d*d)
                if g > out[i, j]: out[i, j] = g

def srgb(*c):
    c = np.array(c, np.float32)/255
    return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4).astype(np.float32)

def to8(lin):
    c = np.clip(lin, 0, 1); c = np.where(c <= .0031308, c*12.92, 1.055*c**(1/2.4)-.055)
    c = c + (np.random.default_rng(1).random(c.shape, dtype=np.float32)-.5)/255
    return (np.clip(c, 0, 1)*255+.5).astype(np.uint8)

SPECIES = {
  # rw ring width, late = sharpness of latewood, pores (per m2, lmin,lmax,wmin,wmax,amp,lo), rays
  'maple':  dict(rw=.0030, late=5, wob=.0012, ring=.52, tone=.30, fib=.20, streak=.30, curl=.05,
                 pores=(1.5e6, .0008,.0030,.00004,.00008,.16,.7), rays=(4.2e5, .0004,.0018,.00008,.00018,.42),
                 pal=[(0,(230,184,122)),(.42,(205,150,88)),(1,(136,80,38))]),
  'walnut': dict(rw=.0042, late=2.2, wob=.0018, ring=.42, tone=.30, fib=.18, curl=.05,
                 pores=(5.5e5, .0020,.0085,.00010,.00020,.62,.30), rays=(1.2e5, .0003,.0010,.00006,.0001,.15),
                 pal=[(0,(142,102,70)),(.35,(108,72,47)),(.7,(76,48,32)),(1,(44,27,19))]),
  'oak':    dict(rw=.0032, late=1.5, wob=.0011, ring=.44, tone=.26, fib=.15, curl=.03,
                 pores=(1.3e6, .0025,.0110,.00014,.00028,.75,.03), rays=(1.5e5, .0020,.0090,.00010,.00022,.40),
                 pal=[(0,(216,182,134)),(.45,(192,152,104)),(1,(128,90,54))]),
  'barn':   dict(rw=.0023, late=2.0, wob=.0016, ring=.62, tone=.34, fib=.34, curl=.0,
                 pores=(4e5, .004,.030,.00010,.00030,.70,.25), rays=(1,.001,.002,.0001,.0002,.0),
                 pal=[(0,(178,166,148)),(.4,(140,126,109)),(.75,(98,86,73)),(1,(48,40,34))]),
}

def ramp(pal, a):
    xs = [p[0] for p in pal]; cs = np.stack([srgb(*p[1]) for p in pal])
    a = np.clip(a, 0, 1)
    return np.stack([np.interp(a, xs, cs[:, k]).astype(np.float32) for k in range(3)], -1)

def board(species, H, W, ppm, seed, D=None, c=None, shift=0.0):
    """One solid board. Returns linear RGB, height 0..1 (1 = face), roughness offset."""
    sp = SPECIES[species]; rng = np.random.default_rng(seed); w = H/ppm
    D = rng.uniform(.006, .042) if D is None else D
    c = w*(rng.uniform(.2, .8) if rng.random() < .62 else rng.choice([-1.1, 1.9])) if c is None else c
    tilt = rng.choice([-1, 1])*rng.uniform(.004, .020)
    prof, tone, fib = rings(H, W, ppm, D, c, tilt, sp['rw']*rng.uniform(.8, 1.25), sp['wob'], sp['late'], seed*101, rng.uniform(0, 40))
    area = H*W/ppm**2
    pores = np.zeros((H, W), np.float32); rays = np.zeros((H, W), np.float32)
    skew = rng.normal()*.012
    n, *p = sp['pores']; strands(pores, prof, int(n*area), ppm, *p, seed+1, skew)
    n, *p = sp['rays']; strands(rays, prof*0, int(n*area), ppm, *p, 1.0, seed+2, skew*1.5)
    U = W/ppm; V = w
    drift = noise2(H, W, V*14, U*2.2, seed+31, 4)
    streak = noise2(H, W, V*140, U*2.0, seed+32, 3)
    curl = noise2(H, W, V*16, U*95, seed+33, 2)*(noise2(H, W, V*6, U*3, seed+34, 2)*.5+.5)
    a = .24 + shift + rng.normal()*.045 + sp['ring']*prof + sp['tone']*tone + sp['fib']*fib*.6 + .30*drift + sp.get('streak', .16)*streak + sp['curl']*curl
    if species == 'maple':                                        # a mineral streak now and then
        m = np.clip(noise2(H, W, V*70, U*1.3, seed+41, 3)-.42, 0, 1)*2.2
        a = a + m*.55
    a = a + rays*.55
    rgb = ramp(sp['pal'], a)
    hue = noise2(H, W, V*9, U*1.6, seed+51, 3)[..., None]          # warm to cool wander
    rgb = rgb*(1+hue*np.array([.05, -.01, -.10], np.float32))
    rgb = rgb*(1-pores[..., None]*np.array([.72, .80, .86], np.float32))
    if species == 'barn':
        ck = np.zeros((H, W), np.float32)
        strands(ck, prof*0, int(520*area), ppm, .03, .22, .0002, .0009, 1.0, 1.0, seed+3, skew)
        rgb = rgb*(1-.88*ck[..., None])
        height = .62+.30*prof+.10*fib-.35*pores-.75*ck
        rough = .02-.0*prof+.1*ck
    else:
        height = .82+.03*fib+.035*prof-.55*pores-.12*rays
        rough = .05*fib+.16*pores-.05*prof+.05*drift
    return rgb, np.clip(height, 0, 1).astype(np.float32), rough.astype(np.float32)

def panel(species, H, W, ppm, seed, widths=(.070, .105), seam=.00016, seam_dark=.62, tone=.07, gap=0.0):
    """Edge-glued boards filling H x W, grain along u."""
    rng = np.random.default_rng(seed); rgb = np.empty((H, W, 3), np.float32)
    hgt = np.empty((H, W), np.float32); rgh = np.empty((H, W), np.float32)
    y = -int(rng.uniform(0, .03)*ppm); k = 0; edges = []
    while y < H:
        h = int(rng.uniform(*widths)*ppm); a, b = max(0, y), min(H, y+h)
        c, g, r = board(species, h, W, ppm, seed*13+k*7+1, shift=rng.normal()*tone)
        if rng.random() < .5: c, g, r = c[:, ::-1], g[:, ::-1], r[:, ::-1]
        rgb[a:b] = c[a-y:b-y]; hgt[a:b] = g[a-y:b-y]; rgh[a:b] = r[a-y:b-y]
        if y+h < H: edges.append(y+h)
        y += h; k += 1
    ii = np.arange(H, dtype=np.float32)[:, None]
    for n, e in enumerate(edges):
        q = noise2(1, W, 1, W/ppm*22, seed+400+n, 3)
        w = max(.7, seam*ppm)*(1+.5*q)
        lo, hi = max(0, e-40), min(H, e+40)
        s = np.exp(-((ii[lo:hi]-e)/w)**2)*(.65+.35*noise2(1, W, 1, W/ppm*9, seed+500+n, 2))
        rgb[lo:hi] *= (1-seam_dark*s)[..., None]; hgt[lo:hi] -= .30*s+gap*s
    return rgb, np.clip(hgt, 0, 1), rgh
