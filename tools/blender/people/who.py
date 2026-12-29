"""Whom the scripts build: CROK_WHO=vera|milo (nothing: Ray, the man). Sources, scratch folder and where the results go follow from it."""
import os
WHO = os.environ.get('CROK_WHO', '')
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.environ.get('CROK_PUBLIC') or os.path.abspath(HERE + '/../../../packages/client/public')
D = os.environ.setdefault('CROK_PEOPLE_SRC', f'/tmp/crok-{WHO or "people"}') + '/'
C = '/home/claude/concepts/'; SRC = dict(face=C + (f'cast/{WHO}_face.png' if WHO else 'man_face.png'), sheet=C + f'cast/{WHO}_expressions.png', head=C + f'mesh/{WHO or "man"}_head.glb', body=C + (f'mesh/{WHO}_body.glb' if WHO else 'mesh/man_rigged_60k.glb'), hand=C + (f'mesh/{WHO}_hand.glb' if WHO else 'mesh/hand.glb'))
FILE = WHO or 'man'
TEX = PUB + '/textures/people/' + (WHO + '/' if WHO else ''); MODELS = PUB + '/models/people/'
os.makedirs(TEX, exist_ok=True); os.makedirs(D, exist_ok=True)

if WHO and os.path.exists(D + 'face.png'): SRC['face'] = D + 'face.png' # the photograph moved and scaled so that the eyes lie where they lie in Ray's: raw/frame.py
# body scan (metres) -> the size everything is built at: eyes 1.642 m over the floor, like Ray's
# assemble.py: head, breadth between the shoulders and the whole person, from work size to life size (the generated heads and shoulders run a little large)
SIZE = dict(vera=(.94, .90, .9447)).get(WHO, (.95, .93, 1.))
K0 = dict(vera=1.0585).get(WHO, 1.)
Y0 = dict(vera=0.).get(WHO, 0.) # and as far forward
