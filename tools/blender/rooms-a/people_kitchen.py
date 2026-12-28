"""Grandma's kitchen: Grandma (rebuilt as one mesh with a face), Pip, who is seven, and Grandpa in his garden hat.
  CROK_SRC=<as rooms-b/people_b.py> CROK_NODE=<as rooms-b/pack.mjs> python3 people_kitchen.py [name ...]   Uses walkons/walkons.py."""
import sys, os, types
HERE = os.path.dirname(os.path.abspath(__file__)); names = sys.argv[1:]; f = os.path.join(HERE, '../walkons/walkons.py'); sys.argv = ['walkons.py', '_none_']
w = types.ModuleType('walkons'); w.__file__ = f; exec(compile(open(f).read(), f, 'exec'), w.__dict__); h, b = w.h, w.b; O, S, H, brow = w.O, w.S, w.H, w.brow
src = open(os.path.join(HERE, 'humans.py')).read(); i = src.index('def body(p):'); src = src[i:src.index('def base_weights')].replace("    tri = lambda x, lo", "    ages = p.get('ages', ages)\n    tri = lambda x, lo"); exec(src, h.__dict__)  # a child: ages=[('child', .9), ...]
PEOPLE = {
    'grandma': dict(gender='female', age=1, muscle=.35, weight=.72, height=.42, skin='old_caucasian_female', eyes='blue', extra={'head/head-round': .4, 'neck/neck-double-incr': .4},
        apron=dict(low=.27, high=.60, colour=(.80, .83, .80)),
        wear=[O('aethelraed_flapper_dress', h.floral(3, (.72, .80, .92)) if hasattr(h, 'floral') else None), S(3, tone=(.5, 1.6, .9)), H('rehmanpolanski_hair_bun_brown', tone=(0, 2.6, .7)), brow(5, tone=(0, 2, .6))]),
    'pip': dict(gender='male', ages=[('child', .9), ('young', .1)], muscle=.5, weight=.5, height=.42, skin='young_caucasian_male2', eyes='brown', extra={'head/head-round': .5, 'ears/l-ear-scale-incr': .5, 'ears/r-ear-scale-incr': .5},
        wear=[O('male_casualsuit02', w.top('02', w.stripes((.70, .16, .10), (.86, .82, .72), 40), (.62, .72, .95))), S(4), H('short02', tint=(1.25, .80, .45)), brow(5, tint=(1.0, .62, .42))]),
    'opa': dict(gender='male', age=1, muscle=.45, weight=.66, height=.55, skin='old_caucasian_male', eyes='blue', extra={'head/head-square': .3, 'nose/nose-scale-vert-incr': .5, 'neck/neck-double-incr': .4, 'stomach/stomach-pregnant-incr': .4},
        wear=[O('male_casualsuit01', w.legs01(w.plaid((.22, .34, .20), (.10, .14, .10), (.70, .66, .50), 46), (.70, .72, .85))), S(1), H('short04', tone=(0, 3.4, .75)), brow(1, tone=(0, 2.6, .6)), ('hats', dict(id='fedora01', fn=w.recolour((.80, .64, .36), .8)))],
        waistcoat=dict(low=.545, half=2.4, colour=(.30, .24, .14))),
}
sys.path.insert(0, HERE); import people_specs; PEOPLE['grandma']['wear'][0] = O('aethelraed_flapper_dress', people_specs.floral(3, (.72, .80, .92)))
if __name__ == '__main__':
    out = os.path.abspath(os.path.join(HERE, '../../../packages/client/public/models/rooms/common/people'))
    for n, p in PEOPLE.items():
        if not names or n in names: w.build(n, p, out)
