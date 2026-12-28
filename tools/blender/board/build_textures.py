"""Builds every board texture. python3 build_textures.py [skin ...]
Needs numpy, scipy, numba, Pillow. Everything is computed here; no outside images.

Surface maps are plan views, EXT metres square, centred on the hole; image right = +x, image down = +z.
Rail maps are unrolled: u = 120 degrees of the ring (repeats 3x), v = arc length of the profile over RAIL_V metres.
"""
import os, sys, time
import numpy as np
from numba import njit, prange
from scipy.ndimage import map_coordinates, gaussian_filter, zoom
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from woodlib import *

IN = .0254
R = 13*IN; EXT = .7044; N = 4096; PPM = N/EXT
RIN = R+2*IN; RW = .020; RAIL_V = .14; RAIL_W, RAIL_H = 4096, 704
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../packages/client/public/textures/board')

def grid(n=N):
    a = (np.arange(n, dtype=np.float32)+.5)/n*EXT-EXT/2
    return np.meshgrid(a, a)            # x (right), z (down)

def save(name, rgb=None, grey=None, hi=None, lo=None, q=(90, 82)):
    im = Image.fromarray(to8(rgb) if rgb is not None else (np.clip(grey, 0, 1)*255+.5).astype(np.uint8))
    for tag, size, qq in (('hi', hi, q[0]), ('lo', lo, q[1])):
        h = round(size*im.height/im.width)
        i = im if im.width == size else im.resize((size, h), Image.LANCZOS)
        p = f'{OUT}/{name}.{tag}.webp'; i.save(p, quality=qq, method=5, use_sharp_yuv=True)
        print(f'  {os.path.basename(p):28s}{size}x{h} {os.path.getsize(p)//1024} KB', flush=True)

def save_surface(skin, rgb, h, r, base, q=(93, 86)):
    save(skin+'-surface', rgb=rgb, hi=4096, lo=2048, q=q)
    save(skin+'-surface-height', grey=h, hi=2048, lo=1024, q=(93, 86))
    save(skin+'-surface-rough', grey=base+r, hi=2048, lo=1024, q=(86, 80))

def patina(seed, amount):
    """Hands and years: a little darker out where fingers rest, uneven all over."""
    x, z = grid(1024); r = np.hypot(x, z)
    n = noise2(1024, 1024, 5, 5, seed, 5)
    m = 1-amount*(np.exp(-((r-.315)/.03)**2)*(.6+.8*n)+.35*n)
    return zoom(m.astype(np.float32), 4, order=1)[..., None]

# ---------- rails ----------
def rail_profile(n=RAIL_H):
    """Radius and height along the profile; the same curve is built in geometry.ts (railProfile)."""
    pts = []
    def arc(cr, cy, a, b, rr, ry):
        for t in np.linspace(a, b, 13): pts.append((cr+rr*np.cos(t), cy+ry*np.sin(t)))
    pts.append((RIN, -.020)); arc(RIN+.007, .022-.006, np.pi, np.pi/2, .007, .006)
    arc(RIN+RW-.008, .022-.008, np.pi/2, 0, .008, .008); arc(RIN+RW-.003, -.052+.003, 0, -np.pi/2, .003, .003)
    p = np.array(pts); s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    v = (np.arange(n)+.5)/n*RAIL_V
    return np.interp(v, s, p[:, 0]), np.interp(v, s, p[:, 1]), v

def rail(species, seed, segs=4, tone=.07, seam=.55):
    """Bricked from segments and turned: straight grain in each, so it runs off the curve towards the joints."""
    rr, yy, vv = rail_profile(); out = np.empty((RAIL_H, RAIL_W, 3), np.float32)
    hh = np.empty((RAIL_H, RAIL_W), np.float32); gg = np.empty_like(hh)
    w = RAIL_W//segs; ppm = 5400; rng = np.random.default_rng(seed)
    for k in range(segs):
        L = int(.235*ppm); H = int(.172*ppm)
        c, h, g = board(species, H, L, ppm, seed*17+k*5, D=rng.uniform(.02, .06), shift=rng.normal()*tone)
        th = ((np.arange(w)+.5)/w-.5)*(2*np.pi/12)
        a = vv[:, None]+.015+(rr[:, None]*(np.cos(th)[None]-1))          # bowed by the turning
        b = rr[:, None]*np.sin(th)[None]+.1175
        co = [np.clip(a*ppm, 0, H-1), np.clip(b*ppm, 0, L-1)]
        sl = slice(k*w, (k+1)*w)
        for q in range(3): out[:, sl, q] = map_coordinates(c[..., q], co, order=1)
        hh[:, sl] = map_coordinates(h, co, order=1); gg[:, sl] = map_coordinates(g, co, order=1)
    x = np.arange(RAIL_W, dtype=np.float32)
    for k in range(segs+1):
        s = np.exp(-((x-k*w)/1.1)**2)*(.7+.3*noise2(RAIL_H, 1, 30, 1, seed+k, 2))
        out *= (1-seam*s)[..., None]; hh -= .25*s
    return out, np.clip(hh, 0, 1), gg, rr, yy

def save_rail(skin, rgb, h, r, base):
    save(skin+'-rail', rgb=rgb, hi=4096, lo=2048, q=(92, 84))
    save(skin+'-rail-height', grey=h, hi=2048, lo=1024, q=(92, 84))
    save(skin+'-rail-rough', grey=base+r, hi=1024, lo=512, q=(86, 80))

# ---------- skins ----------
def maple():
    c, h, r = panel('maple', N, N, PPM, 7, tone=.045)
    c *= patina(3, .07); save_surface('maple', c, h, r, .42)
    c, h, r, _, _ = rail('walnut', 21); save_rail('maple', c, h, r, .42)

def walnut():
    c, h, r = panel('walnut', N, N, PPM, 23, widths=(.075, .12), tone=.06)
    c *= .72*patina(5, .08); save_surface('walnut', c, h, r, .42)
    c, h, r, _, _ = rail('walnut', 44, tone=.05); save_rail('walnut', c*.62, h, r, .40)

@njit(cache=True)
def skate(img, hgt, n, seed, ppm):
    """Blade marks: long arcs cut in short bites, throwing snow to one side."""
    np.random.seed(seed); H, W = img.shape
    for _ in range(n):
        x = np.random.random()*W; y = np.random.random()*H; a = np.random.random()*6.2832
        rad = (.05+.9*np.random.random()**1.6)*ppm*(1 if np.random.random() < .5 else -1)
        L = (.05+.42*np.random.random()**2)*ppm; w = (.00007+.00020*np.random.random()**2)*ppm
        amp = .18+.8*np.random.random()**2.4; side = 1.0 if np.random.random() < .5 else -1.0
        twin = np.random.random() < .22
        fade = .15+.3*np.random.random(); m = int(L*1.4); sp = np.random.random()*999
        for i in range(m):
            q = i/m; e = min(1.0, q/fade, (1-q)/fade); a += (L/m)/rad
            x += np.cos(a)*L/m; y += np.sin(a)*L/m
            g = amp*e*(.72+.45*vn(q*34, sp, 5))
            if g <= 0: continue
            for t in range(2 if twin else 1):
                cx = x-np.sin(a)*t*.0026*ppm; cy = y+np.cos(a)*t*.0026*ppm; rr = int(w*2.5+3)
                for ii in range(max(0, int(cy)-rr), min(H, int(cy)+rr+1)):
                    for jj in range(max(0, int(cx)-rr), min(W, int(cx)+rr+1)):
                        d = -(jj-cx)*np.sin(a)+(ii-cy)*np.cos(a)
                        if abs((jj-cx)*np.cos(a)+(ii-cy)*np.sin(a)) > 1.2: continue
                        k = g*np.exp(-(d/max(w, .75))**2)*min(1.0, w/.75)
                        if k > img[ii, jj]: img[ii, jj] = k
                        if k*.9 > hgt[ii, jj]: hgt[ii, jj] = k*.9
                        dd = d*side
                        if dd > 0 and h3(ii, jj, 77) < .35*g*np.exp(-dd/(w*2.0)):
                            v = g*(.3+.6*h3(ii, jj, 78))
                            if v > img[ii, jj]: img[ii, jj] = v

@njit(cache=True)
def crack(img, x, y, a, L, w, amp, seed):
    H, W = img.shape
    for i in range(int(L)):
        a += .05*vn(i*.02, seed*1.7, 3)+.012*vn(i*.2, seed*2.9, 4); x += np.cos(a); y += np.sin(a)
        ww = w*(.35+.9*abs(vn(i*.012, seed*.7, 8)))*(1-(i/L)**3)
        for k in range(-int(ww*3)-2, int(ww*3)+3):
            jj = int(np.floor(x-np.sin(a)*k)); ii = int(np.floor(y+np.cos(a)*k))
            if 0 <= ii < H and 0 <= jj < W:
                g = amp*np.exp(-(k/max(.7, ww))**2)*(.55+.45*vn(k*.5, i*.05, 9))
                if g > img[ii, jj]: img[ii, jj] = g

def pond():
    rng = np.random.default_rng(4)
    m = np.zeros((N, N), np.float32); g = np.zeros((N, N), np.float32); skate(m, g, 620, 12, PPM)
    fine = np.zeros((N, N), np.float32); fg = np.zeros((N, N), np.float32); skate(fine, fg, 800, 13, PPM)
    sc = noise2(N, N, 5, 5, 61, 6); sf = .55*noise2(N, N, 90, 90, 62, 6)+.75*noise2(N, N, 520, 520, 63, 4)
    scuff = np.clip((sc+.02)*2.0, 0, 1)*(.35+.65*np.clip(sf*2+.4, 0, 1))        # snow ground into the face
    a = np.clip(.08+.34*scuff+.95*m+.36*fine, 0, 1)[..., None]
    deep = srgb(134, 172, 194); mid = srgb(176, 204, 220); snow = srgb(236, 242, 246)
    d = np.clip(.5+noise2(N, N, 3, 3, 71, 5)*1.2, 0, 1)[..., None]
    c = (deep*(1-d)+mid*d)*(1-a)+snow*a
    h = .8+.10*scuff*sf-.65*g-.2*fg
    r = -.02+.34*scuff+.42*np.maximum(m, fine*.5)
    save_surface('pond', c, h, r, .16, q=(90, 82))
    # what lies inside the ice: pressure cracks and strings of bubbles
    n = 2048; k = np.zeros((n, n), np.float32)
    for i in range(26):
        x, y = rng.uniform(0, n, 2); t = rng.uniform(0, 6.28); L = rng.uniform(400, 2200); w = rng.uniform(.8, 3.2)
        crack(k, x, y, t, L, w, rng.uniform(.3, .8), i)
        for b in range(rng.integers(1, 5)):
            q = rng.uniform(0, .4); crack(k, x+np.cos(t)*L*q, y+np.sin(t)*L*q, t+rng.choice([-1, 1])*rng.uniform(.4, 1.1), L*rng.uniform(.1, .4), w*.6, .4, i*31+b)
    veil = np.clip(gaussian_filter(k, 14)*1.1, 0, .4)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    for _ in range(70):
        cx, cy = rng.uniform(0, n, 2)
        for b in range(rng.integers(3, 26)):
            bx, by = cx+rng.normal()*34, cy+rng.normal()*34; rr = rng.uniform(1.0, 6.5)
            x0, y0 = int(max(0, bx-9)), int(max(0, by-9)); s = np.s_[y0:y0+19, x0:x0+19]
            q = np.hypot(xx[s]-bx, yy[s]-by)/rr
            k[s] = np.maximum(k[s], np.where(q < 1, .22+.55*q**4, 0))
    save('pond-inner', grey=np.clip(np.maximum(k, veil), 0, 1), hi=2048, lo=1024, q=(90, 82))
    c, h, r, rr, yy = rail('barn', 31, tone=.10)
    snowed(c, h, r, rr, yy); save_rail('pond', c, h, r, .72)

def snowed(c, h, r, rr, yy):
    dr = np.gradient(rr); dy = np.gradient(yy); up = (np.clip(dr/(np.hypot(dr, dy)+1e-9), 0, 1)**1.5)[:, None]
    n = noise2(RAIL_H, RAIL_W, 3, 22, 91, 5); f = noise2(RAIL_H, RAIL_W, 150, 900, 92, 3); g = noise2(RAIL_H, RAIL_W, 60, 370, 93, 3)
    s = np.clip((up*1.15+n*1.3+.5*g+.35*f-1.05+(1-h)*.55*up)*2.6, 0, 1)
    dust = np.clip(up*.5+.5*n+f*.9-.5, 0, 1)*.6
    s = np.maximum(s, dust); s = s*s*(3-2*s)
    c[:] = c*(1-s[..., None])+srgb(232, 238, 244)*(1-.10*np.abs(f)[..., None])*s[..., None]
    h[:] = np.clip(h*.55+.42*gaussian_filter(s, 2)+.05*f*s, 0, 1); r += .15*s

def quilt_paint(x, z, wx, wz):
    """The painted star for a band of rows: colour, brush field, distance to the nearest seam."""
    P = np.pi/4; ang = np.arctan2(wx, wz); r = np.hypot(wx, wz)
    k = np.floor(ang/P).astype(int); d = ang-(k+.5)*P                       # eight points, on the lines of the pegs
    X = r*np.cos(d); Y = r*np.sin(d); A = np.abs(Y); side = (Y > 0).astype(int); odd = k % 2
    t = np.tan(P/2); ww = .150; Wx, Wy = ww*np.cos(P/2), ww*np.sin(P/2)
    def line(ax, ay, bx, by): L = np.hypot(bx-ax, by-ay); return ((bx-ax)*(A-ay)-(by-ay)*(X-ax))/L       # + = outward side
    T = .288; e1 = line(T, 0, Wx, Wy)*-1                                       # long point, W to tip
    M = .272; Mx, My = M*np.cos(P/2), M*np.sin(P/2); q = .42; Kx, Ky = Wx+(T-Wx)*q, Wy*(1-q)
    e2 = line(Mx, My, Kx, Ky)                                               # gold point between
    e3 = line(.098, 0, Wx, Wy)*-1; Vx, Vy = .5*Wx, .5*Wy; e4 = line(.074, 0, Vx, Vy)*-1
    lt = np.stack([srgb(*p) for p in [(172,56,50),(66,124,132)]]); dk = np.stack([srgb(*p) for p in [(146,42,42),(48,100,114)]])
    gold = srgb(208, 158, 62); gold2 = srgb(196, 142, 50); cream = srgb(226, 211, 176); org = srgb(188, 104, 58); pale = srgb(104, 158, 154)
    o = odd[..., None]; s1 = side[..., None]; E = [e[..., None] for e in (e1, e2, e3, e4)]
    base = np.where(E[1] < 0, np.where(s1 == 1, gold, gold2), cream); reg = np.where(e2 < 0, 1, 0)
    pt = np.where(s1 == 1, lt[odd], dk[odd]); base = np.where(E[0] < 0, pt, base); reg = np.where(e1 < 0, 2, reg)
    mid = np.where(s1 == 1, cream, np.where(o == 1, pale, org)); base = np.where(E[2] < 0, mid, base); reg = np.where(e3 < 0, 3, reg)
    inn = np.where(s1 == 1, lt[1-odd], cream); base = np.where(E[3] < 0, inn, base); reg = np.where(e4 < 0, 4, reg)
    sec = (k % 8)*2+side; pid = np.where(reg == 0, 900, reg*32+sec); c = base.astype(np.float32)
    # nearest seam, for ridges left by the tape
    e = np.where(reg == 0, np.minimum(np.abs(e1), np.abs(e2)), np.where(reg == 1, np.minimum(np.abs(e1), np.minimum(np.abs(e2), r*np.sin(P/2-np.abs(d)))),
        np.where(reg == 2, np.minimum(np.minimum(np.abs(e1), np.abs(e3)), A), np.minimum(np.minimum(np.abs(e3), np.abs(e4)), np.minimum(A, r*np.sin(P/2-np.abs(d)))))))
    e = np.where((reg == 0) & (np.minimum(e1, e2) < 0), 1, e)
    dirs = np.where(reg == 0, 0, (k+.5)*P+np.pi/2+(side*2-1)*.35*(reg % 3))        # brushed along each patch
    u = x*np.cos(dirs)-z*np.sin(dirs); v = x*np.sin(dirs)+z*np.cos(dirs)
    br = strokes(u.astype(np.float32), v.astype(np.float32), pid.astype(np.int32))
    c = c*(1+.12*br+.07*patch_tone(pid.astype(np.int32)))[..., None]
    c *= (1-.28*np.exp(-(e/.00026)**2))[..., None]
    return c.astype(np.float32), br, e.astype(np.float32)

def quilt():
    x, z = grid(); r0 = np.hypot(x, z)
    wx = x+.0006*noise2(N, N, 26, 26, 5, 3); wz = z+.0006*noise2(N, N, 26, 26, 6, 3)      # hand-cut edges
    c = np.empty((N, N, 3), np.float32); br = np.empty((N, N), np.float32); e = np.empty((N, N), np.float32)
    for i in range(0, N, 256):
        s = slice(i, i+256); c[s], br[s], e[s] = quilt_paint(x[s], z[s], wx[s], wz[s])
    del wx, wz, x, z
    wood, wh, wr = panel('barn', N, N, PPM, 63, widths=(.11, .17), tone=.05)
    wood = wood*np.array([1.22, 1.0, .74], np.float32)
    n = noise2(N, N, 7, 7, 81, 6); n2 = noise2(N, N, 60, 60, 82, 4); n3 = noise2(N, N, 900, 60, 83, 3)
    worn = np.clip((n*.8+.55*n2+.55*n3+.7*(.72-wh)+.14*np.exp(-(e/.0015)**2)-.58)*7, 0, 1)
    sc = np.zeros((N, N), np.float32); skate(sc, sc.copy(), 260, 91, PPM); worn = np.maximum(worn, np.clip(sc*1.3-.25+.5*n2, 0, .9))
    worn = np.maximum(worn, np.clip((np.exp(-((R-r0)/.004)**2)+n2*.9-.35)*3, 0, 1)*.8)
    thin = np.clip((n*.9+.42*n2+.5*n3-.12)*2, 0, 1)*.22                       # paint thins before it goes
    K = np.maximum(worn, thin)[..., None]; c = c*(1-K)+wood*K
    c *= (1-.14*np.clip(noise2(N, N, 9, 9, 84, 6)+.1, 0, 1))[..., None]                # grime
    h = np.clip(.62+.05*br+.10*wh+.10*np.exp(-(e/.0003)**2)-worn*(.20+.3*(1-wh)), 0, 1)
    save_surface('quilt', c, h, .16*worn+.05*br, .50, q=(90, 82))
    c, h, r, _, _ = rail('barn', 52, tone=.10); save_rail('quilt', c*np.array([1.02, 1, .97], np.float32), h, r, .74)

@njit(cache=True, parallel=True)
def strokes(u, v, pid):
    o = np.empty(u.shape, np.float32)
    for i in prange(u.shape[0]):
        for j in range(u.shape[1]):
            p = pid[i, j]*3.7
            o[i, j] = .55*vn(v[i, j]*1500+p, u[i, j]*14+p, 7)+.35*vn(v[i, j]*3300+p, u[i, j]*26, 8)+.5*vn(v[i, j]*160+p, u[i, j]*12+p, 9)
    return o

@njit(cache=True, parallel=True)
def patch_tone(pid):
    o = np.empty(pid.shape, np.float32)
    for i in prange(pid.shape[0]):
        for j in range(pid.shape[1]): o[i, j] = h3(pid[i, j], 5, 3)*2-1
    return o

def neon():
    n = noise2(N, N, 4, 4, 8, 5)
    save_surface('neon', srgb(14, 14, 18)*(1+.10*n)[..., None], .6+.02*n, .05*np.clip(n, 0, 1), .10, q=(60, 55))
    x = noise2(RAIL_H, RAIL_W, 900, 40, 5, 3); y = noise2(RAIL_H, RAIL_W, 3, 30, 6, 4)     # brushed along the ring
    save_rail('neon', srgb(26, 26, 31)*(1+.22*x+.12*y)[..., None], .6+.25*x, .12*x+.06*y, .40)

@njit(cache=True)
def chips(ids, edge, n, rmin, rmax, seed, gap, base):
    """Drops angular stone chips, big ones first, keeping cement between them."""
    np.random.seed(seed); H, W = ids.shape; put = 0
    px = np.empty(9); py = np.empty(9)
    for t in range(n):
        q = (1-t/n)**1.3; rr = (rmin+(rmax-rmin)*q)*(.8+.4*np.random.random())
        cx = np.random.random()*W; cy = np.random.random()*H; m = 4+int(np.random.random()*4)
        st = 1+.8*np.random.random(); al = np.random.random()*3.1416; a = np.random.random()
        for k in range(m):
            th = 6.2832*(k+a+.55*(np.random.random()-.5))/m; q = rr*(.72+.4*np.random.random())
            X = q*np.cos(th)*st**.5; Y = q*np.sin(th)/st**.5
            px[k] = cx+X*np.cos(al)-Y*np.sin(al); py[k] = cy+X*np.sin(al)+Y*np.cos(al)
        x0 = max(0, int(px[:m].min()-gap)); x1 = min(W, int(px[:m].max()+gap)+1); y0 = max(0, int(py[:m].min()-gap)); y1 = min(H, int(py[:m].max()+gap)+1)
        ok = True
        for pas in range(2):
            for i in range(y0, y1):
                for j in range(x0, x1):
                    d = 1e9
                    for k in range(m):
                        l = (k+1) % m; ex = px[l]-px[k]; ey = py[l]-py[k]; L = np.sqrt(ex*ex+ey*ey)+1e-6
                        d = min(d, ((j-px[k])*-ey+(i-py[k])*ex)/L)
                    d += 1.6*vn(j*.09, i*.09, 55)+.7*vn(j*.3, i*.3, 56)      # broken, not cut
                    if pas == 0:
                        if d > -gap and ids[i, j] >= 0: ok = False; break
                    elif d > 0: ids[i, j] = base+t; edge[i, j] = d
                if not ok: break
            if not ok: break
        put += ok
    return put

@njit(cache=True, parallel=True)
def stone(ids, edge, pal, out, hgt, rgh):
    H, W = ids.shape; m = pal.shape[0]
    for i in prange(H):
        for j in range(W):
            d = ids[i, j]
            if d < 0: continue
            k = int(h3(d, 1, 9)*m); kind = h3(d, 2, 9); ox = h3(d, 3, 9)*500; oy = h3(d, 4, 9)*500
            a = h3(d, 5, 9)*6.28; X = (j*np.cos(a)+i*np.sin(a))*.012; Y = (-j*np.sin(a)+i*np.cos(a))*.012
            cl = fbm(X+ox, Y+oy, 21, 5); ve = abs(vn(X*1.3+ox+cl*2.2, Y*.55+oy, 22)); g = vn(j*.45, i*.45, 23)*.5+vn(j*.9, i*.9, 24)*.5
            s = 1+.22*(h3(d, 6, 9)-.5)+.26*cl+.10*g
            vein = max(0.0, 1-ve*14)*(.55 if kind > .45 else .1)
            e = min(1.0, edge[i, j]/1.6)
            for c in range(3):
                v = pal[k, c]*s; v = v*(1-vein)+vein*(.62 if pal[k, 1] < .3 else .45)
                out[i, j, c] = out[i, j, c]*(1-e)+v*e
            hgt[i, j] = .80+.02*e; rgh[i, j] = -.05+.03*g

def terrazzo():
    ids = np.full((N, N), -1, np.int32); edge = np.zeros((N, N), np.float32); mm = PPM/1000; b = 0
    for n, lo, hi, gap in ((900, 3.2*mm, 8.0*mm, 2.4*mm), (9000, 1.6*mm, 3.4*mm, .9*mm), (60000, .4*mm, 1.3*mm, .35*mm)):
        print('  chips', chips(ids, edge, n, lo, hi, 5+b, gap, b)); b += n
    n = noise2(N, N, 12, 12, 7, 5); f = noise2(N, N, 900, 900, 8, 3)
    c = srgb(226, 220, 208)*(1+.05*n+.09*f)[..., None]
    h = .78+.03*f; r = .06+.05*f
    pale = [(238,234,226),(214,208,196),(232,222,204),(198,192,182),(222,218,212),(206,198,184)]
    pal = np.stack([srgb(*p) for p in pale+pale[:3]+[(186,112,78),(204,140,102),(118,136,116),(66,84,74),(168,156,140),(94,88,82),(196,156,118)]])
    stone(ids, edge, pal, c, h, r)
    pin = np.zeros((N, N), np.float32); strands(pin, pin*0, 4200, PPM, .0002, .0005, .0002, .0005, .9, 1, 5, 0)      # pinholes in the cement
    pin *= ids < 0; c *= (1-.45*pin)[..., None]; h -= .5*pin
    save_surface('terrazzo', c, h, r, .24, q=(90, 82))
    c, h, r, _, _ = rail('oak', 77); save_rail('terrazzo', c, h, r, .44)

def glass():
    """Fumed walnut, near black, round a leaded rose. The wood under the rose is left blank: nobody ever sees it."""
    import glassrose
    c, h, r = panel('walnut', N, N, PPM, 91, widths=(.085, .13), tone=.05)
    g = c.mean(-1, keepdims=True); c = (g+(c-g)*.75)*np.array([.52, .475, .455], np.float32)*patina(6, .08)
    x, z = grid(); k = np.clip((np.hypot(x, z)-.198)/.003, 0, 1)
    for cx, cz, q in ((0, 0, .021), (-.19*EXT, -.13*EXT, .021)): k = np.maximum(k, np.clip((q-np.hypot(x-cx, z-cz))/.002, 0, 1))      # the bore and floor of the hole
    del x, z
    c = c*k[..., None]+c.mean((0, 1))*(1-k[..., None]); h = h*k+.82*(1-k); r = r*k
    save_surface('glass', c, h, r, .42, q=(88, 82))
    c, h, r, _, _ = rail('walnut', 63, tone=.04); g = c.mean(-1, keepdims=True); save_rail('glass', (g+(c-g)*.75)*np.array([.34, .31, .305], np.float32), h, r, .38)
    dye, lead, rip = glassrose.build()
    save('glass-dye', rgb=dye, hi=2048, lo=1024, q=(90, 84)); save('glass-lead', grey=lead, hi=2048, lo=1024, q=(94, 90)); save('glass-ripple', grey=rip, hi=2048, lo=1024, q=(88, 80))

# ---------- shared ----------
def shared():
    n = 2048; ext = .36; ppm = n/ext                                       # tiling wear, .36 m
    s = np.zeros((n, n), np.float32); scratches(s, 1500, 3, ppm)
    save('wear-scratch', grey=s, hi=2048, lo=1024, q=(88, 80))
    m = _tile(1024, 6, 5, 5); f = _tile(1024, 220, 2, 6); g = _tile(1024, 40, 4, 7)
    d = np.clip(.42+.55*m+.30*g+.16*f, 0, 1)
    rng = np.random.default_rng(3); sp = np.zeros((1024, 1024), np.float32)
    ij = rng.integers(0, 1024, (5200, 2)); sp[ij[:, 0], ij[:, 1]] = rng.uniform(.3, 1, 5200); sp = np.clip(gaussian_filter(sp, .6, mode='wrap')*2.2, 0, 1)
    save('wear-dust', grey=np.clip(d*.6+.4*sp, 0, 1), hi=1024, lo=512, q=(80, 72))
    # disc timber: left half long grain, right half end grain, 80 mm of wood each
    n = 1024; ppm = n/.08
    c, h, _ = board('maple', n, n, ppm, 19, D=.02, c=.05)
    a = c.mean(-1); lo, hi = np.percentile(a, [1, 99]); L = np.clip((a-lo)/(hi-lo), 0, 1)
    yy, xx = np.mgrid[0:n, 0:n]/ppm
    q = np.hypot(xx-.04, yy+.05)+.0006*noise2(n, n, 9, 9, 3, 4); t = q/.0021+.5*noise2(n, n, 4, 4, 4, 2); fr = t-np.floor(t)
    E = .66-.42*fr**5+.05*noise2(n, n, 5, 5, 6, 4)
    pr = np.zeros((n, n), np.float32); strands(pr, pr*0, 26000, ppm, .00007, .00014, .00006, .00011, .55, 1, 9, 0); E = E-.5*pr
    th = np.arctan2(xx-.04, yy+.05); E += .07*noise_line(th*900, q*30)
    save('disc-grain', grey=np.clip(np.hstack([.12+.8*L, E]), 0, 1), hi=2048, lo=1024, q=(90, 82))

@njit(cache=True)
def noise_line(a, b):
    o = np.empty(a.shape, np.float32)
    for i in range(a.shape[0]):
        for j in range(a.shape[1]): o[i, j] = vn(a[i, j], b[i, j], 4)
    return o

@njit(cache=True)
def _tile(n, f, o, s):
    """Noise that wraps."""
    out = np.zeros((n, n), np.float32)
    for i in range(n):
        for j in range(n):
            a = .5; F = f; t = 0.0
            for k in range(o):
                x = j/n*F; y = i/n*F; xi = int(x); yi = int(y); fx = x-xi; fy = y-yi
                fx = fx*fx*(3-2*fx); fy = fy*fy*(3-2*fy); x1 = (xi+1) % F; y1 = (yi+1) % F
                A = h3(xi, yi, s+k); B = h3(x1, yi, s+k); C = h3(xi, y1, s+k); D = h3(x1, y1, s+k)
                t += a*(2*(A+(B-A)*fx+(C-A)*fy+(A-B-C+D)*fx*fy)-1); a *= .5; F *= 2
            out[i, j] = t
    return out

@njit(cache=True)
def scratches(s, n, seed, ppm):
    np.random.seed(seed); H = s.shape[0]
    for q in range(n):
        x = np.random.random()*H; y = np.random.random()*H; a = np.random.random()*6.2832
        L = (.004+.07*np.random.random()**3)*ppm; bend = np.random.normal()*.7/ppm/.03
        amp = .10+.55*np.random.random()**4; m = int(L)
        for i in range(m):
            e = min(1.0, i/(m*.25+1), (m-i)/(m*.25+1)); a += bend; x += np.cos(a); y += np.sin(a)
            xi = int(np.floor(x)); yi = int(np.floor(y)); fx = x-xi; fy = y-yi; g = amp*e
            for (I, J, w) in ((yi, xi, (1-fx)*(1-fy)), (yi, xi+1, fx*(1-fy)), (yi+1, xi, (1-fx)*fy), (yi+1, xi+1, fx*fy)):
                I %= H; J %= H; s[I, J] = max(s[I, J], g*w)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    allm = dict(shared=shared, maple=maple, walnut=walnut, pond=pond, quilt=quilt, neon=neon, terrazzo=terrazzo, glass=glass)
    if len(sys.argv) != 2:                       # one process each: 4K float maps are heavy
        import subprocess
        for k in (sys.argv[1:] or allm): subprocess.run([sys.executable, os.path.abspath(__file__), k], check=True)
        sys.exit()
    for k in sys.argv[1:]:
        t = time.time(); print(k, flush=True); allm[k](); print(f'  {time.time()-t:.0f}s', flush=True)
