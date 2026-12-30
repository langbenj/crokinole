"""Whom the scripts build: CROK_WHO=vera|milo (nothing: Ray, the man). Sources, scratch folder and where the results go follow from it."""
import os
WHO = os.environ.get('CROK_WHO', '')
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.environ.get('CROK_PUBLIC') or os.path.abspath(HERE + '/../../../packages/client/public')
D = os.environ.setdefault('CROK_PEOPLE_SRC', f'/tmp/crok-{WHO or "people"}') + '/'
C = '/home/claude/concepts/'; SRC = dict(face=C + (f'cast/{WHO}_face.png' if WHO else 'man_face.png'), sheet=C + f'cast/{WHO}_expressions.png', head=C + f'mesh/{WHO or "man"}_head.glb', body=C + (f'mesh/{WHO}_body.glb' if WHO else 'mesh/man_rigged_60k.glb'), hand=C + (f'mesh/{WHO}_hand.glb' if WHO else 'mesh/hand.glb'))
FILE = WHO or 'man'
TEX = PUB + '/textures/people/' + (WHO + '/' if WHO else ''); MODELS = PUB + '/models/people/'
os.makedirs(TEX, exist_ok=True); os.makedirs(D, exist_ok=True)
# what differs from the man, by name: who_<who>.py; own('x', y) is y for whoever says nothing about x
try: OWN = __import__('who_' + (WHO or 'ray')).OWN
except ModuleNotFoundError: OWN = {}
own = OWN.get
if OWN.get('LOOK'): SRC['head'] = C + f'look/{WHO or "ray"}_head.glb' # the newer set of pictures, one file each, and the scan made from it: raw/frame.py
if own('HEAD'): SRC['head'] = own('HEAD')
if (WHO or own('LOOKS')) and os.path.exists(D + 'face.png'): SRC['face'] = D + 'face.png' # moved so that the eyes lie where they lie in the man's: raw/frame.py
