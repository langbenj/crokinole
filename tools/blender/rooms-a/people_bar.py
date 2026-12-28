"""Mel, who is learning to tend bar, and Nana, who plays darts. python3 people_bar.py [name ...]   (CROK_SRC as for rooms-b/people_b.py)"""
import sys, os, types, subprocess
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); names = sys.argv[1:]
f = os.path.join(HERE, '../rooms-b/people_b.py'); sys.argv = ['people_b.py', '_none_']; b = types.ModuleType('people_b'); b.__file__ = f; exec(compile(open(f).read(), f, 'exec'), b.__dict__)
O, S, H, brow, U = b.O, b.S, b.H, b.brow, b.U
def darts():
    """a league shirt: dark plum with a gold check yoke"""
    def f(n, m):
        a = b.weave(n, m, (.20, .045, .13), 5, .04); y, x = np.mgrid[0:n, 0:m]; p = n // 26
        d = (((x + y) % p) < p * .10) | (((x - y) % p) < p * .10); a[d] = (.62, .44, .12); return a
    return f
PEOPLE = {
    'mel': dict(gender='female', age=.52, muscle=.48, weight=.46, height=.52, skin='young_caucasian_female2', eyes='green', extra={U + 'mouth-corner-puller': .25, 'nose/nose-scale-vert-incr': .15},
        wear=[O('female_casualsuit01', b.top('f', b.plain((.60, .60, .56)), (.35, .36, .42))), S(4), H('ponytail01', tint=(1.25, .62, .38)), brow(5, tint=(1.1, .7, .5))]),
    'nana': dict(gender='female', age=1, muscle=.3, weight=.74, height=.36, skin='old_caucasian_female', eyes='blue', extra={'head/head-round': .3, 'neck/neck-double-incr': .3, 'stomach/stomach-pregnant-incr': .2, U + 'mouth-corner-puller': .3},
        wear=[O('male_casualsuit01', b.top('01', darts(), (1.2, .95, .7))), S(3), H('short04', tone=(0, 2.8, .75)), ('hats', dict(id='fedora01', fn=lambda a: np.concatenate([np.clip(a[..., :3], 0, .34) * (.62, .56, .60), a[..., 3:]], -1))), brow(5, tone=(0, 2, .6))]),
}
if __name__ == '__main__':
    out = os.path.join(HERE, '../../../packages/client/public/models/rooms/common/people')
    for n, p in PEOPLE.items():
        if names and n not in names: continue
        b.humans.build(n, p)
        for suf, a in (('', ['--tex', '512', '--q', '84', '--simplify', '.5', '--error', '.003']), ('-low', ['--tex', '256', '--q', '76', '--simplify', '.22', '--error', '.03'])):
            print(subprocess.run(['node', f'{HERE}/../rooms-b/pack.mjs', f'{b.TMP}/{n}.glb', f'{out}/{n}{suf}.glb', *a], capture_output=True, text=True).stdout.strip().split('\n')[-1])
