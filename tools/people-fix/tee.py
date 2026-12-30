from g import *;import cv2,subprocess
R='packages/client/public/'
def git(n):return subprocess.run(['git','-C','/home/claude/crokinole','show','HEAD:'+R+n],capture_output=True).stdout
def load(q):
    open(f't_{q}.glb','wb').write(git(f'models/people/vera_{q}.glb'));g=G(f't_{q}.glb');m=g.mesh('cloth');A=m['attributes'];return g,m,g.get(A['POSITION']),g.get(A['NORMAL']),g.get(A['TEXCOORD_0']),g.view(m['indices'])[:,0].reshape(-1,3).astype(int)
def tex(n):return cv2.imdecode(np.frombuffer(git(f'textures/people/vera/{n}.webp'),np.uint8),1)
def samp(t,uv):h,w=t.shape[:2];return t[np.clip((uv[:,1]%1*h).astype(int),0,h-1),np.clip((uv[:,0]%1*w).astype(int),0,w-1)][:,::-1].astype(float)
if __name__=='__main__':
    for q in('high','low'):
        g,m,p,n,uv,F=load(q);t=tex('cloth_color_'+q);c=samp(cv2.GaussianBlur(t,(0,0),2),uv[F].mean(1));P=p[F];ce=P.mean(1);print(q,p.min(0).round(3),p.max(0).round(3),len(F),t.shape)
        S=1700;W=np.full((1000,1500,3),40,np.uint8);W2=W.copy();fr=(ce[:,2]>0)&(ce[:,1]>.95);o=np.argsort(ce[:,2])
        cream=(c[:,2]>c[:,0]*.52)&(c[:,0]>90)
        for i in o:
            if not fr[i]:continue
            xy=np.c_[(P[i,:,0]+.22)*S,(1.5-P[i,:,1])*S].astype(int);cv2.fillPoly(W,[xy],tuple(int(v) for v in c[i,::-1]));cv2.polylines(W,[xy],True,(0,0,0) if not cream[i] else (0,160,0),1);cv2.fillPoly(W2,[xy],tuple(int(v) for v in c[i,::-1]))
        cv2.imwrite(f'tee_{q}.png',np.hstack([W[:,:760],W2[:,:760]]))
