cd /tmp/crok-people; O=/home/claude/crokinole/docs/shots/people; mkdir -p $O; export S="man.settle(7);man.anticipate(0);"
bash s.sh 640x480 4 "room=bar" "dev.V.g=[[0,.46,.66],[0,.33,-.5],30];dev.look('g');man.settle(3)" -- "man.setMood('aiming');dev.aim({place:.05,aim:0,drag:.5});man.settle(2.5)" -- "dev.aim(null);man.setMood('watching');$S;man.anticipate(1);man.settle(1.3)" -- "$S;man.face.play('ownBrilliant',1,0);man.settle(.6)" -- "man.settle(1.2)" -- "$S;man.face.play('ownNear',1,0);man.settle(1.1)" -- "$S;man.face.play('ownBlunder',1,0);man.settle(1)" -- "$S;man.face.play('ownBlunder',1,1);man.settle(1)" -- "$S;man.face.play('yourBrilliant',1,0);man.settle(1)" -- "$S;man.face.play('yourBlunder',1,0);man.settle(1.1)" -- "$S;man.react('laugh');man.settle(1.1)" -- "$S;man.face.play('thinking',1,0);man.settle(1)"
cp a.jpg $O/expressions.jpg; echo sheet1
for l in night morning golden fluorescent; do bash s.sh 700x700 3 "light=$l" "dev.V.c=[[.04,.47,-.06],[0,.445,-.66],24];dev.look('c');man.lookAt(new THREE.Vector3(.04,.47,.3));man.settle(2.5)" -- "man.face.play('ownGood',1,0);man.settle(.9)" -- "man.settle(7);man.face.play('laugh',1,2);man.settle(1)"; cp a.jpg l_$l.jpg; done
python3 -c "
from PIL import Image
s=Image.new('RGB',(2100,2800))
for i,l in enumerate('night morning golden fluorescent'.split()):s.paste(Image.open(f'l_{l}.jpg'),(0,700*i))
s.resize((1575,2100)).save('$O/closeups-four-lights.jpg',quality=88)"; echo sheet2
bash s.sh 960x600 2 "room=bar&hand" "dev.V.g=[[0,.46,.66],[0,.1,-.3],50];dev.look('g');hand.setIdle();hand.settle(1);man.settle(3)" -- "dev.pose({side:.8,forward:.45});man.settle(2)" -- "dev.pose({side:-.7,rise:.6});man.settle(2)" -- "dev.pose({forward:.3});dev.aim({place:.15,aim:.02,drag:.7});man.settle(2.5)" -- "man.flick();man.update(.06)" -- "dev.pose({});man.settle(5);dev.aim(null);dev.handAim({place:.12,aim:0,drag:.6});hand.settle(2);dev.look('mine')" -- "dev.look('handclose')" -- "hand.flick();hand.update(.03);hand.update(.03)"
cp a.jpg $O/seated-lean-aim-hand.jpg; echo sheet3
