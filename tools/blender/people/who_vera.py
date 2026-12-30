"""Vera's own numbers for the build (who.py hands them out as OWN). She is built at the size at which her eyes lie at the man's height (SCALE) and brought to life size at the end (SIZE, ALL).
What needs more than a number (skin, terracotta and hair told apart, the rope twists, lids) stands in the scripts under WHO == 'vera'."""
_w = 'macrodetails/universal-female-'
_rg = lambda c: __import__('numpy').log((c[:, 0] + .02) / (c[:, 1] + .02)) # skin .30-.50, terracotta over .62, cream under .12, hair near 0
OWN = dict(TIGHT=True, LOOK=True, LIFT=0, MOUTH_WIDE=dict(grin=.80, laugh=.62), GENTLER=dict(laugh=.36), PATCH=True, LIP_ROUND=dict(laugh=.0008, grin=.0008), LIP_FULL=dict(laugh=.0016, grin=.0016), JAW=.70, TEETH=(1.0, .22, 1.06), TEETH_SHADE=[1, .95, .80, .56, .36, .22], SMILE_ARC=.0015, WEAVE='look/linen.png', DYE_LAB=(-9, -9, -4), SKULL=((0, .004, 1.675), (.086, .108, .100), 2.25),
  SCALE=1.0798, SIZE=(.94, .97), ALL=.9447, # body scan -> work size; head, breadth between the shoulders, the whole person -> life size
  BODY={'macrodetails/african-female-young': 1., _w + 'young-averagemuscle-averageweight': .65, _w + 'young-averagemuscle-maxweight': .35},
  FACE={},
  PUPILS=(((795, 922), (1241, 922)), ((465.6, 494), (698.5, 494))), CUBIC=True,
  JOINT_Y={'neck_01': .046}, # the wrapped neck runs out behind: over the shoulders, as in the man
  BITE_MOVE=(-.0004, .0014), LOWER_AT=(-.0046, .0046), LASH=1.8, LID_LIFT=.0015, LIDS=1.4, # both eyes alike, lids that meet and run round the ball: prep.py
  SKIN_A=7.5, SCAN_A=8, SKIN_L=22, HAND_TONE=[49., 14., 21.], HAND_FULL=1.05, ROUND=.35,
  SHIRT=lambda c: _rg(c) > .58, CLOTH=lambda c: (_rg(c) > .58) | (_rg(c) < .15), # c: colours 0..1
  SCALP=lambda hb, P: hb * 0 + [21., 6., 8.] + (hb - hb.mean((0, 1)))[..., :1] * [.35, 0, 0],
  IRIS_COLORS=[[6, 5, 5], [6, 5, 5], [18, 11, 8], [34, 20, 13], [40, 25, 16], [33, 21, 14], [22, 14, 11], [14, 10, 9]], # deep brown
  EYE_WHITE=[190, 176, 165.], VEINS=.6,
  TWISTS=dict(side=-1, part=.024, field=.0215, thin=.86, step=.0054, n=54, r=.0072, low=1.332, long=(.345, .43), over=.70, pitch=.040), TWIST_TONE=[40, 31, 28.], # finger-thick, parted on her left, over her right shoulder
  GOLD=True, TONE=lambda a: (lambda n: (255 * (a / 255.) ** .80 * [1.02, 1., .94]).clip(0, 255).astype('uint8'))(0),
)
