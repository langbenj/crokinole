import mediapipe as mp,cv2,numpy as np
h=mp.solutions.hands.Hands(static_image_mode=True,max_num_hands=1,min_detection_confidence=.2)
out=[]
for n in('hand_back','hand_palm'):
    im=cv2.imread(f'/home/claude/concepts/{n}.png');s=cv2.resize(im,None,fx=.35,fy=.35);r=h.process(cv2.cvtColor(s,cv2.COLOR_BGR2RGB));L=np.array([(p.x*im.shape[1],p.y*im.shape[0]) for p in r.multi_hand_landmarks[0].landmark]);np.save(n+'_lm.npy',L)
    v=cv2.resize(im,None,fx=.2,fy=.2)
    for i,(x,y) in enumerate(L*.2):cv2.circle(v,(int(x),int(y)),5,(0,255,0),-1);cv2.putText(v,str(i),(int(x)+6,int(y)),0,.6,(255,0,0),2)
    out.append(v)
cv2.imwrite('b.jpg',np.hstack(out))
