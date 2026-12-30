"""Milo's own numbers for the build (who.py hands them out as OWN). The scripts were written round a grown man whose eyes are 1.644 m up and 10 cm in front of his ankles, so the
boy is built with his head where the man's is: MOVE is added to his body scan at the start and taken away again by assemble.py. His scan is as wide between the eyes as the man's, so nothing is enlarged."""
import numpy as np
_m = 'macrodetails/'
def bare(c, cen):
    """His shirt is as warm as his skin, but far yellower: what tells them apart is how much blue is left beside the red."""
    x, z = np.abs(cen[:, 0]), cen[:, 2]; r, g, b = c.T; blue = b / (r + 1e-3); flesh = (blue > .50) & (blue < .86) & (r > .32); arm = (x > .23) & (z < 1.36); head = (z > 1.45) & ((z > 1.475) | (cen[:, 1] > -.09)) & (np.hypot(cen[:, 0], cen[:, 1] + .02) < .10)
    return arm, head, (arm & flesh) | (x > .335) | (head & flesh) | ((z > 1.56) & (blue < 1.0) & ~((blue < .48) & (r > .4)))
def paint(a): return __import__("overshirt").paint(a) # mustard as it came (a boy in mustard stands in the kitchen already), olive over a navy T-shirt as in his portrait
def scalp(lab, P):
    """What shows between the locks: warm brown, and toward the forehead more and more like skin in the shade of the hair."""
    f = np.clip((-.045 - P[..., 1]) / .04, 0, 1)[..., None]; n = (lab[..., :1] - lab[..., :1].mean()) * .35; return np.concatenate([19 + 11 * f + n, 6 + 5 * f, 8 + 8 * f], 2).astype(np.float32)
def bust(v, f, uv, img):
    """The faces of the T-shirt his head was scanned in: navy, in the lower part, and whatever hangs together with it."""
    from ras import tex; c = np.mean([tex(img, (uv * np.array(k)[:, None]).sum(1)) for k in ((.34, .33, .33), (.7, .15, .15), (.15, .7, .15), (.15, .15, .7))], 0); z = v[f].mean(1)[:, 2]; t = (z - v[:, 2].min()) / np.ptp(v[:, 2]); navy = (c[:, 2] > c[:, 0]) & (t < .42); r = np.zeros(len(v)); n = np.zeros(len(v))
    for _ in range(8):
        r[:] = n[:] = 0; [np.add.at(r, f[:, i], navy) for i in range(3)]; [np.add.at(n, f[:, i], 1) for i in range(3)]; navy = ((r / np.maximum(n, 1))[f].mean(1) > .4) & (t < .42)
    return navy
def tone(a):
    import cv2; L = cv2.cvtColor(a.astype(np.float32) / 255, cv2.COLOR_RGB2LAB); k = np.clip((L[..., :1] - 25) / 15, 0, 1); L = L + k * ((L * [1, .84, .92] + [3.5, 0, 0]) - L); return np.clip(cv2.cvtColor(L.astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1) * 255 # the rooms' lamps are warm already
OWN = dict(BUST=bust, THIN=True, BY_FORM=True, LID_EDGE=True, TIGHT=True, LOOK=True, LIFT=0,
  MOVE=(0, -.037, .433), HEIGHT=1.36,
  BODY={_m + 'caucasian-male-child': 1, _m + 'universal-male-child-averagemuscle-averageweight': 1},
  FACE={'head/head-round': .3, 'cheek/l-cheek-volume-incr': .3, 'cheek/r-cheek-volume-incr': .3}, LIKE_MAN=True,
  BARE=bare, WAIST=.98, FRINGE=1.682, HAIR_LUM=.40, HAIRLINE=0, CURLS=(30000, 16000), NECK_CUT=1.462, NECK_RAD=(.073, -.006), CARD_TRIS=10, NECK_EDGE=lambda p: (np.hypot(p[:, 0], p[:, 1]) < .078) & (np.abs(p[:, 2] - 1.494 - .63 * (p[:, 1] + .061)) < .012), 
  DEPTH=(.55, .0065), EYE=.0140, LIDS=1.4, FOLDS=.75, CREASE=.28, UNEVEN=.05, SCALP=scalp, IRIS=.0068, TUCK=1.53, CLOTH=lambda c: ~((c[:, 2] / (c[:, 0] + 1e-3) > .50) & (c[:, 2] / (c[:, 0] + 1e-3) < .86) & (c[:, 0] > .3)),
  SKIN_A=7, OLIVE=(41, -5.5, 16), NAVY=(21, 3, -17), FRINGE_OFF=True, WRINKLES=.45, PORES=.4,
  HAND=.152, HAND_TONE=[63, 14.5, 21.5], HAND_AT=(.30, 1.235), COLLARBONE=(.022, -.035, 1.478), PELVIS_Y=-.028, SLEEVE_X=.22, SIZE=(.94, 1.), ARM=1.2, NECKLINE=(1.455, .0),
  CHIN=[.003, -.117, 1.554], BITE=(-.1174, 1.5815), MOUTH_X=.0023, UPPER=([.0100, .0062, .0064, .0062, .0060, .0090], [.0098, .0084, .0090, .0078, .0072, .0068]), LEVEL={5: 1.05}, ARCH=.0258, GAP=.0002, TEETH=(1.0, .24, .92), LOWER_AT=(-.0038, .0062), SLIM=.045, HAIR_SOFT=.4, BAND=2.6, HOOK=.013, HAIRS=5.4, LOCKS=4, LOOSE=(800, 420), HAIR_TONE=[19, 5, 6.5], HAIR_CONTRAST=1.05, HAIR_MAX=40, HAIR_EDGE=13, DYE=paint,
  IRIS_COLORS=[[6, 5, 5], [6, 5, 5], [22, 13, 9], [48, 27, 16], [66, 38, 22], [56, 32, 19], [34, 20, 13], [20, 13, 10]], TONE=tone, IRIS_FIBRE=(.4, .24, .14), EYE_WHITE=[194, 184, 171.], VEINS=.25,
  EARS=((90, ((360, 253), (434, 350), (303, 551), (303, 303), (262, 440)), ((368, 218), (440, 310), (335, 471), (313, 281), (306, 414))),
        (-90, ((440, 254), (361, 350), (493, 552), (492, 303), (540, 440)), ((423, 219), (358, 310), (460, 471), (490, 281), (507, 414)))),
)
