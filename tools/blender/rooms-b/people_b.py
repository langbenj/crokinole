"""People for the cottage, hall and cafe. python3 people_b.py [name ...]
Uses the figure builder in ../rooms-a/humans.py and CC0 MakeHuman data (npm ara3d-data). The painted shirts of that data carry a project
logo, so every top is repainted here with plain, knitted or checked cloth."""
import sys, os, subprocess
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.environ.get('CROK_SRC', '/tmp/crok-rooms-b/src') + '/ara3d/package/assets'; TMP = '/tmp/crok-rooms-b/people'
os.makedirs(TMP, exist_ok=True); names = sys.argv[1:]; sys.argv = ['humans.py', SRC, TMP, '_none_']; sys.path.insert(0, os.path.join(HERE, '../rooms-a'))
# the builder only lifts an apron off the front; a waistcoat needs the back too
import types
humans = types.ModuleType('humans'); _f = os.path.join(HERE, '../rooms-a/humans.py'); humans.__file__ = _f
exec(compile(open(_f).read().replace("(n[:, 2] > .15)", "(n[:, 2] > p['apron'].get('front', .15))"), _f, 'exec'), humans.__dict__)

def weave(n, m, rgb, seed=3, amp=.05): r = np.random.default_rng(seed); y, x = np.mgrid[0:n, 0:m]; return np.array(rgb)[None, None] * (1 + amp * np.sin(x * np.pi / 2) + amp * np.sin(y * np.pi / 2) + r.normal(0, .03, (n, m)))[..., None]
def plain(rgb): return lambda n, m: weave(n, m, rgb)
def knit(rgb):
    def f(n, m): y, x = np.mgrid[0:n, 0:m]; k = .86 + .14 * np.abs(np.sin(x * np.pi / 7 + .8 * np.sin(y * np.pi / 4))) * (.8 + .2 * np.sin(y * np.pi / 2)); return weave(n, m, rgb) * k[..., None]
    return f
def plaid(a, b, c, p=64):
    def f(n, m):
        y, x = np.mgrid[0:n, 0:m]; g = weave(n, m, a, 5, .03)
        for v in (x, y): w = ((v % p) < p * .38)[..., None]; g = g * (1 - .5 * w) + np.array(b) * .5 * w; t = ((v % p > p * .66) & (v % p < p * .71))[..., None]; g = g * (1 - .6 * t) + np.array(c) * .6 * t
        return g
    return f
KEEPS = {'02': lambda x, y: (y > .42) & (x < .775), '04': lambda x, y: (y > .42) & (x < .76), '06': lambda x, y: y > .43, 'f': lambda x, y: (y > .40) & (x < .72), '01': lambda x, y: (x > .37) & (x < .73) | (y < .27) & (x < .33) | (x > .72) & (y < .22), '03': lambda x, y: (y < .60) & (x > .06) & (x < .77)}
def top(which, cloth, legs=(1, 1, 1)):
    """Repaints everything outside the trousers. legs = trouser tint."""
    def f(a):
        n, m = a.shape[:2]; y, x = np.mgrid[0:n, 0:m]; k = KEEPS[which](x / m, y / n)[..., None]; q = a.copy(); q[..., :3] = np.where(k, np.clip(a[..., :3] * np.array(legs), 0, 1), np.clip(cloth(n, m), 0, 1)); return q.astype(np.float32)
    return f
def vest(a):
    """hi-vis waistcoat painted on the plain sweater: orange with two reflective bands"""
    n, m = a.shape[:2]; q = top('01', plain((.88, .30, .05)))(a); y, x = np.mgrid[0:n, 0:m]; return q
U = 'expression/units/caucasian/'; SMILE = {U + 'mouth-corner-puller': .35}; brow = lambda i, **k: ('eyebrows', dict(id=f'eyebrow{i:03d}', **k)); GREY = (0, 2.6, .8); MAN = {'head/head-square': .25}
O = lambda id, fn=None, **k: ('outfits', dict(id=id, **({'fn': fn} if fn else {}), **k)); S = lambda i, **k: ('shoes', dict(id=f'shoes{i:02d}', **k)); H = lambda id, **k: ('hair', dict(id=id, **k))
PEOPLE = {
    'referee': dict(gender='male', age=.8, muscle=.5, weight=.62, height=.5, skin='middleage_caucasian_male', eyes='grey', extra=MAN, wear=[O('male_casualsuit01', top('01', plaid((.16, .18, .20), (.30, .32, .34), (.5, .5, .5)), (1.1, .95, .75))), S(1, tone=(.6, .5, 1)), H('short04', tone=GREY), brow(1, tone=(0, 2, .7))],
                    apron=dict(low=.52, high=.835, half=2.6, uv=.2, front=-2, png=lambda: hivis())),
    'olga': dict(gender='female', age=.95, muscle=.4, weight=.66, height=.42, skin='old_caucasian_female', eyes='blue', extra={'head/head-round': .4}, wear=[O('female_casualsuit01', top('f', knit((.34, .10, .16)), (.5, .5, .55))), S(3), H('short03', tone=GREY), brow(5, tone=(0, 2, .6))]),
    'walt': dict(gender='male', age=.95, muscle=.45, weight=.7, height=.5, skin='old_caucasian_male', eyes='blue', extra={**MAN, 'neck/neck-double-incr': .4}, wear=[O('male_casualsuit02', top('02', knit((.20, .23, .17)), (.75, .7, .6))), S(5), H('short04', tone=(0, 3, .75)), brow(1, tone=(0, 2.4, .7))]),
    'dev': dict(gender='male', age=.55, muscle=.5, weight=.45, height=.55, skin='young_african_male', race={'african': 1}, eyes='brown', wear=[O('male_casualsuit04', top('04', knit((.45, .43, .40)))), S(4), H('short01', tint=(.35, .3, .28)), brow(2)]),
    'rosa': dict(gender='female', age=.72, muscle=.45, weight=.55, height=.5, skin='middleage_asian_female', race={'asian': 1}, eyes='brown', wear=[O('female_casualsuit01', top('f', knit((.12, .20, .30)), (.6, .6, .65))), S(3), H('bob02', tint=(.55, .45, .4)), brow(6)]),
    'gus': dict(gender='male', age=.75, muscle=.55, weight=.85, height=.6, skin='middleage_caucasian_male', eyes='brown', extra={'neck/neck-double-incr': .6, 'stomach/stomach-pregnant-incr': .25}, wear=[O('male_casualsuit02', top('02', plaid((.36, .08, .06), (.06, .06, .07), (.6, .5, .3)))), S(1), H('short02', tint=(.6, .5, .42)), brow(3)]),
    'jan': dict(gender='female', age=.6, muscle=.45, weight=.5, height=.55, skin='middleage_caucasian_female', eyes='green', wear=[O('female_casualsuit01', top('f', plain((.30, .27, .14)))), S(4), H('ponytail01'), brow(5)]),
    'waiter': dict(gender='male', age=.55, muscle=.5, weight=.42, height=.52, skin='young_caucasian_male2', eyes='brown', extra={'nose/nose-scale-vert-incr': .3}, wear=[O('male_casualsuit02', top('02', plain((.46, .50, .52)), (.35, .35, .42))), S(4), H('short01', tint=(.5, .4, .35)), brow(4)], apron=dict(low=.27, high=.74, half=2.0, png=lambda: humans.PEOPLE and apron((.30, .27, .22)))),
    'nadia': dict(gender='female', age=.55, muscle=.45, weight=.45, height=.5, skin='young_african_female', race={'african': 1}, eyes='brown', wear=[O('female_casualsuit01', top('f', knit((.62, .50, .34)))), S(3), H('afro01', tint=(.5, .42, .38)), brow(6)]),
    'theo': dict(gender='male', age=.56, muscle=.5, weight=.5, height=.55, skin='young_caucasian_male', eyes='blue', extra={'chin/chin-prominent-incr': .3}, wear=[O('male_casualsuit02', top('02', knit((.24, .05, .08)))), S(1), H('short02', tint=(.7, .52, .4)), brow(2)]),
    'chessman': dict(gender='male', age=.72, muscle=.4, weight=.6, height=.5, skin='middleage_asian_male', race={'asian': 1}, eyes='brown', wear=[O('male_casualsuit02', top('02', knit((.38, .38, .37)), (.55, .55, .6))), S(2), H('short04', tint=(.6, .58, .56)), brow(1)]),
    'wader': dict(gender='male', age=.7, muscle=.5, weight=.72, height=.5, skin='middleage_caucasian_male', eyes='brown', extra=MAN, wear=[O('male_casualsuit02', top('02', plaid((.10, .22, .30), (.5, .5, .42), (.7, .6, .3)))), S(1), H('short02', tint=(.6, .5, .42)), brow(1)]),
}
def apron(c):
    import io; b = io.BytesIO(); Image.fromarray((np.clip(weave(256, 256, c), 0, 1) * 255).astype(np.uint8)).save(b, 'PNG'); return b.getvalue()
def hivis():
    import io; n = 512; a = weave(n, n, (.92, .33, .06)); y, x = np.mgrid[0:n, 0:n] / n
    for c in (.30, .66): a[abs(y - c) < .045] = (.62, .64, .62); a[(abs(y - c) >= .045) & (abs(y - c) < .075)] = (.80, .85, .12)
    b = io.BytesIO(); Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(b, 'PNG'); return b.getvalue()
ROOM = dict(wader='cottage', waiter='cafe', nadia='cafe', theo='cafe', chessman='cafe')
for n, p in PEOPLE.items():
    if names and n not in names: continue
    humans.build(n, p); out = os.path.join(HERE, '../../../packages/client/public/models/rooms', ROOM.get(n, 'hall')); os.makedirs(out, exist_ok=True)
    for suf, a in (('', ['--tex', '768', '--q', '84', '--simplify', '.5', '--error', '.003']), ('-low', ['--tex', '256', '--q', '76', '--simplify', '.4', '--error', '.01'])): print(subprocess.run(['node', f'{HERE}/pack.mjs', f'{TMP}/{n}.glb', f'{out}/{n}{suf}.glb', *a], capture_output=True, text=True).stdout.strip().split('\n')[-1])
