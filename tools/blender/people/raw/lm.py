import mediapipe as mp,cv2,sys,numpy as np
fm=mp.solutions.face_mesh.FaceMesh(static_image_mode=True,refine_landmarks=True,min_detection_confidence=.2)
for f,o in zip(sys.argv[1::2],sys.argv[2::2]):
    im=cv2.imread(f);r=fm.process(cv2.cvtColor(im,cv2.COLOR_BGR2RGB))
    if not r.multi_face_landmarks: print('none',f);continue
    L=np.array([(p.x*im.shape[1],p.y*im.shape[0],p.z*im.shape[1]) for p in r.multi_face_landmarks[0].landmark]);np.save(o,L);print(f,L.shape,L[[33,133,362,263,1,61,291,152]].round())
