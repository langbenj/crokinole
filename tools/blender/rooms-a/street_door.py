"""Pictures for the bar's door and for the bus that passes the window.
  /home/claude/tools/bl/bin/python street_door.py door|bus   -> public/models/rooms/bar/street-door.webp, street-bus.webp"""
import sys, os, math, random, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from panolib import *
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../packages/client/public/models/rooms/bar'); what = sys.argv[1]; s = reset()
s.cycles.samples = 24; s.cycles.use_denoising = True; s.view_settings.view_transform = 'Standard'
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co = bpy.data.objects.new('c', cam); s.collection.objects.link(co); s.camera = co; cam.sensor_fit = 'HORIZONTAL'
def shoot(w, h, wide, cx, cy, z, path, q=82):
    cam.ortho_scale = wide; co.location = P(cx, cy, z); co.rotation_euler = (math.pi / 2, 0, 0); s.render.resolution_x, s.render.resolution_y = w, h; s.render.filepath = '/tmp/rb/' + path + '.png'; bpy.ops.render.render(write_still=True); Image.open('/tmp/rb/' + path + '.png').convert('RGB').save(f'{OUT}/{path}.webp', quality=q)
bg = s.world.node_tree.nodes['Background']
if what == 'door':
    bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = .8; area((-.6, 2.6, 1.6), (.42, 1.1, 0), (1.2, .4), (1, .95, .9), 22)
    dk, lt = (.050, .019, .009), (.175, .072, .030); wv, wh = wood('dv', dk, lt, 'y', (.28, .5), .35), wood('dh', dk, lt, 'x', (.28, .5), .35); br = plain('br', (.70, .46, .16), .24, 1, .45)
    W, H = .84, 2.03
    for x in (0, W - .13): span(x, x + .13, 0, H, 0, .04, wv, .004)
    for a, b in ((0, .22), (.86, .98), (H - .16, H)): span(.13, W - .13, a, b, .002, .038, wh, .004)
    span(.13, W - .13, .22, .86, .008, .02, wv, 0); span(.19, W - .19, .28, .80, .012, .034, wv, .014)
    span(.02, W - .02, .02, .17, .036, .042, br, .002)
    for x in (.13, W - .145): span(x, x + .015, .98, H - .16, .01, .032, wv, .006)
    shoot(512, 1237, W, W / 2, H / 2, 2, 'street-door')
else:
    bg.inputs[0].default_value = (.5, .6, .7, 1); bg.inputs[1].default_value = .25; R = random.Random(5); L_ = 10.4
    cream, grey, pole = plain('cr', (.62, .60, .50), .5), plain('gr', (.10, .16, .20), .7), plain('po', (.75, .55, .08), .3)
    span(0, L_, .6, 2.3, -2.2, -2.15, cream, 0); span(0, L_, 2.2, 2.25, -2.2, 0, cream, 0)
    for k in range(8): span(.5 + k * 1.3, 1.6 + k * 1.3, 1.15, 1.9, -2.14, -2.13, plain('n%d' % k, (.015, .02, .035), .2), .02)
    for x in range(9): area((x * 1.2 + .5, 2.17, -1.1), (x * 1.2 + .5, 0, -1.1), (.9, .16), (1, .93, .78), 26)
    seats = [(x * .82 + .6, z) for x in range(12) for z in (-.45, -1.7)]; ppl = sorted(glob.glob('/tmp/rb/people/street-*.glb')) + sorted(glob.glob('/tmp/crok-rooms-b/people/*.glb'))
    ppl = [p for p in ppl if not any(q in p for q in ('street-ada', 'street-push', 'street-kid', 'mel', 'nana'))]
    for i, (x, z) in enumerate(seats):
        span(x - .30, x - .20, .6, 1.42, z - .4, z + .3, grey, .03)
        if R.random() < .55:
            standing = R.random() < .22 and z < -1
            n0 = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=ppl[(i * 5) % len(ppl)]); new = [o for o in bpy.data.objects if o not in n0]
            rt = bpy.data.objects.new('g', None); s.collection.objects.link(rt); rt.location = P(x + (.35 if standing else 0), (.30 if standing else -.02) + R.uniform(-.03, .03), z + (.55 if standing else 0)); rt.rotation_euler = (0, 0, R.choice([0, .3, -1.3, -1.5, -.9]) if not standing else R.uniform(-1, 1)); rt.scale = (1, 1, 1)
            for o in new:
                if o.parent is None: o.parent = rt
                if o.type == 'ARMATURE':  # arms down: the models rest with them out
                    for sd, k in (('L', 1), ('R', -1)):
                        pb = o.pose.bones['upperarm01_' + sd]; h0 = pb.head.copy(); pb.matrix = Matrix.Translation(h0) @ Matrix.Rotation(k * .72, 4, 'Y') @ Matrix.Translation(-h0) @ pb.matrix; bpy.context.view_layer.update()
    for k in range(4): tube([(1.3 + k * 2.6, .6, -.9), (1.3 + k * 2.6, 2.2, -.9)], .018, pole, smooth=False)
    s.view_settings.exposure = 0
    shoot(1536, 166, L_, L_ / 2, 1.55, .3, 'street-bus', 74)
