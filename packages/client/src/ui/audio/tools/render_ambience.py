#!/usr/bin/env python3
"""Renders the five ambience beds from nothing but noise and oscillators. No recordings, no words.
usage: render_ambience.py OUT_DIR [env ...]     needs numpy, scipy, ffmpeg"""
import sys, os, subprocess, tempfile
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, lfilter
from scipy.io import wavfile

SR = 32000; DUR = 36.0; N = int(SR * DUR)
rng = np.random.default_rng(1876)
U = rng.uniform
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'bandpass', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'highpass', fs=SR, output='sos'), x)
def noise(n=N): return rng.standard_normal(n)
def rms(x): return np.sqrt(np.mean(x ** 2) + 1e-12)
def norm(x, db): return x * 10 ** (db / 20) / rms(x)
def pan(x, p): a = (p + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)])
def slow(lo, hi, step):
    k = int(DUR / step) + 3; return np.interp(np.arange(N) / SR, np.arange(k) * step, U(lo, hi, k))
def room(x, t60, bright, wet):
    n = int(SR * t60); out = []
    for c in range(2):
        ir = lp(rng.standard_normal(n), bright) * np.exp(-6.9 * np.arange(n) / n); ir[:int(SR * .006)] = 0; ir /= np.sqrt(np.sum(ir ** 2))
        out.append(x[c] * (1 - wet) + fftconvolve(x[c], ir)[:N] * wet)
    return np.stack(out)
def put(dst, x, t, g=1., p=0.):
    i = int(t * SR); x = x[:max(0, N - i)]; dst[:, i:i + len(x)] += pan(x * g, p)

VOWELS = [(730, 1090, 2440), (570, 840, 2410), (440, 1020, 2240), (300, 870, 2240), (270, 2290, 3010), (390, 1990, 2550), (530, 1840, 2480), (660, 1720, 2410), (490, 1350, 1690), (640, 1190, 2390)]
def reson(x, f, bw):
    r = np.exp(-np.pi * bw / SR); return lfilter([(1 - r)], [1, -2 * r * np.cos(2 * np.pi * f / SR), r * r], x)
def talker(female, busy):
    """Speech-shaped murmur: phrases of random syllables, so there is nothing to understand."""
    out = np.zeros(N); base = U(175, 215) if female else U(95, 130); scale = 1.16 if female else 1.
    t = U(0, 4)
    while t < DUR - 1:
        m = int(U(4, 14))
        for k in range(m):
            d = U(.11, .27) * (1.4 if k == m - 1 else 1); n = int(d * SR)
            f0 = base * (1.12 - .22 * k / m) * U(.93, 1.09) * np.linspace(1, U(.93, 1.05), n)
            ph = np.cumsum(f0) / SR; src = lp(2 * (ph % 1) - 1 + .05 * noise(n), 1500, 1)
            v = VOWELS[rng.integers(len(VOWELS))]
            y = reson(src, v[0] * scale, 90) + .5 * reson(src, v[1] * scale, 110) + .25 * reson(src, v[2] * scale, 160)
            y *= np.sin(np.pi * np.linspace(0, 1, n)) ** .7 * U(.5, 1)
            if U() < .45:
                c = int(U(.03, .08) * SR); y[:c] += bp(noise(c), 2200, 6500) * np.hanning(c) * .03
            i = int(t * SR); y = y[:N - i]; out[i:i + len(y)] += y; t += d * U(.8, 1.0)
            if t > DUR - 1: break
        t += U(.3, 1.2) if U() < busy else U(1.5, 6)
    return out / (rms(out) + 1e-9)
def crowd(n, busy, bright, t60, wet=.85):
    x = np.zeros((2, N))
    for i in range(n): x += pan(lp(talker(U() < .5, busy), bright) * U(.35, 1), U(-.9, .9))
    return room(x, t60, bright * 1.3, wet)
def ring(f, d, amps=((1, 1), (2.32, .6), (4.25, .35), (6.63, .2))):
    n = int(SR * d * 5); t = np.arange(n) / SR
    y = sum(a * np.sin(2 * np.pi * f * r * U(.99, 1.01) * t + U(0, 6)) * np.exp(-t / (d / r ** .6)) for r, a in amps if f * r < 14000)
    return y * np.minimum(1, t / .0008)
def clinks(dst, count, lo, hi, d, g):
    for _ in range(count):
        t, p = U(1, DUR - 2), U(-.8, .8)
        for k in range(rng.integers(1, 4)): put(dst, ring(U(lo, hi), d), t, g * U(.3, 1), p); t += U(.05, .2)
def thud(dst, count, g, f=(70, 160)):
    n = int(.25 * SR); t = np.arange(n) / SR
    for _ in range(count): put(dst, np.sin(2 * np.pi * U(*f) * t) * np.exp(-t / .035) + lp(noise(n), 700) * np.exp(-t / .012) * .5, U(1, DUR - 1), g * U(.4, 1), U(-.8, .8))
def hum(f, parts, drift=.15): t = np.arange(N) / SR; return sum(a * np.sin(2 * np.pi * f * k * t + U(0, 6)) for k, a in parts) * (1 + drift * slow(-1, 1, 2.))
def rain(g, drops):
    a = np.stack([bp(noise(), 500, 7000, 1) for _ in range(2)]) * slow(.6, 1, 3.); x = a * 10 ** (g / 20) / rms(a)
    n = int(.03 * SR); t = np.arange(n) / SR
    for _ in range(drops): put(x, np.sin(2 * np.pi * (U(900, 2600) * t + 9000 * t * t)) * np.exp(-t / .005), U(.1, DUR - .1), 10 ** (g / 20) * U(.3, 2.2), U(-1, 1))
    return x

def bar():
    x = norm(crowd(11, .6, 1500, .7), -26) + rain(-42, 260) + pan(norm(hum(60, ((1, 1), (2, .8), (3, .2), (4, .25))), -45), .5)
    c = np.zeros((2, N)); clinks(c, 11, 2100, 4200, .11, .012); thud(c, 9, .035); return x + room(c, .7, 5000, .5)
def kitchen():
    x = pan(norm(hum(60, ((1, 1), (2, .9), (3, .15), (5, .12), (7, .05))) + .5 * lp(noise(), 260), -34), -.4) + np.stack([norm(lp(noise(), 500, 1), -44) for _ in range(2)])
    c = np.zeros((2, N)); n = int(.05 * SR); t = np.arange(n) / SR
    for i in range(int(DUR)):  # wall clock, tick and tock differ
        f = 1900 if i % 2 else 1650
        put(c, (np.sin(2 * np.pi * f * t) + .6 * np.sin(2 * np.pi * f * 2.3 * t)) * np.exp(-t / .004) + .5 * np.sin(2 * np.pi * 420 * t) * np.exp(-t / .012), i + .3, .02, .45)
    clinks(c, 3, 1700, 2600, .09, .006); thud(c, 4, .02); return x + room(c, .45, 4500, .4)
def cottage():
    # lake on the stones, a small fire, crickets far off, one loon across the water
    t = np.arange(N) / SR; waves = np.arange(0, DUR + 3, 3.1)
    lap = sum(np.exp(-((t - t0 - U(-.7, .7)) / U(.5, 1.1)) ** 2) * U(.4, 1) for t0 in waves)
    x = norm(np.stack([bp(noise(), 180, 1300, 1) for _ in range(2)]) * (.25 + lap), -35)
    for f, p, r in ((4300, -.7, 1.15), (4720, .6, .93), (4480, .1, 1.31)):
        chirp = (np.sin(2 * np.pi * 30 * t) > 0) * ((t * r) % 1 < .32); x += pan(np.sin(2 * np.pi * f * t) * lp(chirp.astype(float), 120) * .0032, p)
    c = pan(norm(lp(noise(), 420, 1) * slow(.4, 1, .35), -39), .55); n = int(.02 * SR)
    for _ in range(150): put(c, hp(noise(n) * np.exp(-np.arange(n) / SR / U(.0008, .004)), 900), U(.1, DUR - .1), .02 * U(.1, 1) ** 2, .55 + U(-.1, .1))
    lo = np.zeros((2, N))
    for at, ts, fs in ((9, (0, .4, .6, 1.4, 1.6, 2.4), (640, 640, 860, 840, 650, 620)), (24, (0, .5, .7, 1.9), (600, 610, 800, 780))):
        tt = np.arange(int(ts[-1] * SR)) / SR; f = np.interp(tt, ts, fs)
        ph = 2 * np.pi * np.cumsum(f * (1 + .004 * np.sin(2 * np.pi * 5 * tt))) / SR
        put(lo, (np.sin(ph) + .12 * np.sin(2 * ph) + .05 * np.sin(3 * ph)) * np.sin(np.pi * tt / ts[-1]) ** .6, at, .03, -.5)
    return x + c + room(lo, 2.6, 2500, .85)
def hall():
    x = norm(crowd(7, .4, 1300, 2.0, .95), -31) + np.stack([norm(lp(noise(), 240, 1), -38) for _ in range(2)])
    c = np.zeros((2, N)); thud(c, 14, .05, (90, 210)); clinks(c, 4, 1500, 2600, .08, .006); n = int(.12 * SR); t = np.arange(n) / SR
    for at in (6., 27.):  # someone crossing the floor
        for k in range(8): put(c, np.sin(2 * np.pi * U(150, 190) * t) * np.exp(-t / .02) + bp(noise(n), 900, 2600) * np.exp(-t / .006) * .4, at + k * .56 + U(-.02, .02), .035 * U(.6, 1), -.7 + k * .18)
    return x + room(c, 2.0, 3500, .8)
def cafe():
    x = norm(crowd(8, .5, 1900, .5), -28) + np.stack([norm(lp(noise(), 900, 1), -44) for _ in range(2)])
    c = np.zeros((2, N)); clinks(c, 17, 2600, 5200, .05, .011); thud(c, 6, .025, (110, 220))
    for at, d in ((13., 3.2), (30., 1.6)):  # steam wand behind the counter
        n = int(d * SR); e = np.minimum(1, np.linspace(0, d, n) / .25) * np.minimum(1, np.linspace(d, 0, n) / .5); put(c, bp(noise(n), 1800, 6500) * e * (1 + 3 * lp(noise(n), 25)), at, .008, .7)
    return x + room(c, .5, 6000, .45)

TARGET = dict(bar=-33, kitchen=-41, cottage=-37, hall=-36, cafe=-34)   # RMS dBFS, before the game volume
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for name in sys.argv[2:] or TARGET:
        x = norm(hp(globals()[name](), 45), TARGET[name]); peak = np.abs(x).max()
        if peak > .5: x *= .5 / peak
        with tempfile.NamedTemporaryFile(suffix='.wav') as f:
            wavfile.write(f.name, SR, x.T.astype(np.float32))
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f.name, '-c:a', 'libmp3lame', '-b:a', '64k', '-map_metadata', '-1', f'{out}/{name}.mp3'], check=True)
        print(name, 'rms %.1f peak %.1f dBFS' % (20 * np.log10(rms(x)), 20 * np.log10(np.abs(x).max())), os.path.getsize(f'{out}/{name}.mp3') // 1024, 'KB')
