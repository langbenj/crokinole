"""New guests for the board game cafe, made by walkons.py. python3 cafe_people.py [name ...]"""
import sys, os, types
HERE = os.path.dirname(os.path.abspath(__file__)); names = sys.argv[1:]; f = os.path.join(HERE, 'walkons.py'); sys.argv = ['walkons.py', '_none_']
w = types.ModuleType('walkons'); w.__file__ = f; exec(compile(open(f).read(), f, 'exec'), w.__dict__)
O, S, H, brow, top, plain, knit, plaid, stripes, recolour, SQ = w.O, w.S, w.H, w.brow, w.top, w.plain, w.knit, w.plaid, w.stripes, w.recolour, w.SQ
PEOPLE = {
    # the barista: solemn about milk
    'sol': dict(gender='male', age=.58, muscle=.5, weight=.44, height=.53, skin='young_asian_male', race={'asian': 1}, eyes='darkbrown', extra={'chin/chin-prominent-incr': .2},
        wear=[O('male_casualsuit04', top('04', plain((.62, .56, .46)), (.35, .35, .40))), S(1, tone=(.5, .5, 1)), H('rehmanpolanski_hair_bun_brown', tone=(.3, .45, 1)), brow(2, tint=(.6, .6, .6))], apron=dict(low=.26, high=.62, colour=(.10, .20, .15))),
    # the two who build the tower
    'mira': dict(gender='female', age=.52, muscle=.45, weight=.42, height=.46, skin='young_caucasian_female', eyes='green', extra={'nose/nose-scale-vert-decr': .2},
        wear=[O('female_casualsuit01', top('f', stripes((.78, .70, .55), (.62, .20, .14), 40), (.45, .45, .52))), S(2), H('braid01', tint=(.75, .50, .32)), brow(6, tint=(.8, .6, .4))]),
    'kofi': dict(gender='male', age=.54, muscle=.45, weight=.36, height=.50, skin='young_african_male', skintone=(.85, 1.25, .95), race={'african': 1}, eyes='brown',
        wear=[O('male_casualsuit02', top('02', knit((.42, .34, .55)), (.72, .66, .55))), S(2), H('afro01', tint=(.55, .45, .40)), brow(1, tint=(.6, .6, .6))]),
    # has lost a die
    'greta': dict(gender='female', age=.80, muscle=.42, weight=.62, height=.50, skin='middleage_caucasian_female', eyes='bluegreen', extra={'head/head-oval': .4},
        wear=[O('female_casualsuit01', top('f', knit((.07, .33, .36)), (.62, .50, .42))), S(3, tone=(.6, 1.2, 1)), H('afro01', tint=(4.2, 2.0, 1.0)), brow(5, tint=(1.4, .8, .5))]),
    # retired, bald, a tweed jacket and all the time in the world
    'emil': dict(gender='male', age=.98, muscle=.4, weight=.60, height=.48, skin='old_caucasian_male', eyes='grey', extra={'nose/nose-scale-horiz-incr': .4, 'neck/neck-double-incr': .4},
        wear=[O('male_casualsuit05', tone=(.55, 1.5, .95)), S(1, tone=(.7, .6, 1)), brow(1, tone=(0, 3, .6))]),
    # walks past the window, dressed for a meeting
    'hugo': dict(gender='male', age=.66, muscle=.52, weight=.50, height=.60, skin='middleage_caucasian_male', eyes='brown', extra={'chin/chin-prominent-incr': .4},
        wear=[O('toigo_male_double-breasted_suit'), S(1, tone=(.3, .4, 1)), H('short04', tint=(.55, .42, .36)), brow(3)]),
}
if __name__ == '__main__':
    out = os.path.abspath(os.path.join(HERE, '../../../packages/client/public/models/rooms/cafe'))
    for n, p in PEOPLE.items():
        if not names or n in names: w.build(n, p, out)
