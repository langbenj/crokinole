"""Milo's own numbers for the build (who.py hands them out as OWN). The scripts were written round a grown man whose eyes are 1.644 m up and 10 cm in front of his ankles, so the
boy is built with his head where the man's is: MOVE is added to his body scan at the start and taken away again by assemble.py. His scan is as wide between the eyes as the man's, so nothing is enlarged."""
import numpy as np
_m = 'macrodetails/'
def bare(c, cen):
    """His shirt is as warm as his skin, but far yellower: what tells them apart is how much blue is left beside the red."""
    x, z = np.abs(cen[:, 0]), cen[:, 2]; r, g, b = c.T; blue = b / (r + 1e-3); flesh = (blue > .50) & (blue < .86) & (r > .32); arm = (x > .23) & (z < 1.36); head = (z > 1.45) & ((z > 1.475) | (cen[:, 1] > -.09)) & (np.hypot(cen[:, 0], cen[:, 1] + .02) < .10)
    return arm, head, (arm & flesh) | (x > .335) | (head & flesh) | ((z > 1.56) & (blue < 1.0) & ~((blue < .48) & (r > .4)))
def dye(a):
    """The mustard shirt becomes leaf green (a boy in mustard stands in the kitchen already): same light and folds, buttons, T-shirt and jeans untouched."""
    import cv2
    f = a.astype(np.float32) / 255; w = np.clip((.86 - f[..., 2] / (f[..., 0] + 1e-3)) / .10, 0, 1) * np.clip((f[..., 0] - .10) / .10, 0, 1) * np.clip((f[..., 0] - f[..., 1]) / .04, 0, 1); w = cv2.GaussianBlur(w, (0, 0), .8)[..., None]
    L = cv2.cvtColor(f, cv2.COLOR_RGB2LAB); l = L[..., 0]; c = np.clip(np.hypot(L[..., 1], L[..., 2]) / 50, 0, 1.15); g = np.stack([l * .69 - 1, -19 * c + (L[..., 1] - 14) * .25, 20 * c], 2).astype(np.float32); t = (np.clip((24 - l) / 8, 0, 1) * np.clip((-L[..., 2] - 3) / 5, 0, 1))[..., None]; f = f * (1 - t) + np.clip(cv2.cvtColor((L * [1.15, 1, 1.25] + [6, 0, -4]).astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1) * t # and the T-shirt is seen to be navy
    return (np.clip(cv2.cvtColor(g, cv2.COLOR_LAB2RGB), 0, 1) * w + f * (1 - w)) * 255
def scalp(lab, P):
    """What shows between the locks: warm brown, and toward the forehead more and more like skin in the shade of the hair."""
    f = np.clip((-.045 - P[..., 1]) / .04, 0, 1)[..., None]; n = (lab[..., :1] - lab[..., :1].mean()) * .35; return np.concatenate([27 + 13 * f + n, 11 + 3 * f, 17 + 4 * f], 2).astype(np.float32)
OWN = dict(TIGHT=True,
  MOVE=(0, -.037, .433), HEIGHT=1.36,
  BODY={_m + 'caucasian-male-child': 1, _m + 'universal-male-child-averagemuscle-averageweight': 1},
  FACE={'head/head-round': .3, 'cheek/l-cheek-volume-incr': .3, 'cheek/r-cheek-volume-incr': .3}, LIKE_MAN=True,
  BARE=bare, WAIST=.98, FRINGE=1.682, HAIR_LUM=.40, HAIRLINE=0, CURLS=(30000, 16000), NECK_CUT=1.462, NECK_RAD=(.073, -.006), CARD_TRIS=10, TIPS=24, NECK_EDGE=lambda p: (np.hypot(p[:, 0], p[:, 1]) < .078) & (np.abs(p[:, 2] - 1.494 - .63 * (p[:, 1] + .061)) < .012), 
  DEPTH=(.55, .0065), EYE=.0140, LIDS=1.4, FOLDS=.75, CREASE=.28, UNEVEN=.05, SCALP=scalp, IRIS=.0068, TUCK=1.53, CLOTH=lambda c: ~((c[:, 2] / (c[:, 0] + 1e-3) > .50) & (c[:, 2] / (c[:, 0] + 1e-3) < .86) & (c[:, 0] > .3)),
  SKIN_A=7, FRINGE_OFF=True, WRINKLES=.45, PORES=.4,
  HAND=.152, HAND_TONE=[63, 14.5, 21.5], HAND_AT=(.30, 1.235), COLLARBONE=(.022, -.035, 1.478), PELVIS_Y=-.028, SLEEVE_X=.22, SIZE=(.94, 1.), ARM=1.2, NECKLINE=(1.455, .0),
  CHIN=[.003, -.112, 1.557], BITE=(-.1212, 1.5836), GAP=.0002, TEETH=(1.0, .24, .92), LOWER_AT=(-.0038, .0062), HAIR_TONE=[32, 7, 12], HAIR_CONTRAST=1.6, HAIR_MAX=45, HAIR_EDGE=13, DYE=dye,
  IRIS_COLORS=[[7, 6, 6], [7, 6, 6], [30, 18, 12], [74, 45, 27], [100, 62, 38], [84, 51, 31], [50, 31, 20], [28, 18, 14]], IRIS_FIBRE=(.5, .3, .18), EYE_WHITE=[214, 208, 202.], VEINS=.25,
  EARS=((90, ((342, 250), (421, 342), (306, 523), (306, 296), (263, 428)), ((367, 220), (430, 306), (334, 469), (313, 281), (306, 414))),
        (-90, ((439, 255), (363, 333), (497, 525), (490, 307), (533, 429)), ((432, 220), (367, 307), (461, 469), (492, 282), (507, 414)))),
)
