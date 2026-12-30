import cv2,numpy as np
P='/home/claude/crokinole/packages/client/public/textures/people/milo/';import subprocess,sys
def git(n):
    b=subprocess.run(['git','-C','/home/claude/crokinole','show','HEAD:packages/client/public/textures/people/milo/'+n],capture_output=True).stdout;return cv2.imdecode(np.frombuffer(b,np.uint8),1)
c=git('head_color_high.webp').astype(np.float32);S=4096/1100;Y,X=np.mgrid[0:4096,0:4096].astype(np.float32)/S;bl=lambda a,s:cv2.GaussianBlur(a,(0,0),s)
lum=bl(c.mean(2),6)
# scalp: dark stubble, one big piece
m=(lum<112).astype(np.uint8);m=cv2.morphologyEx(m,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(131,131)));n,l,st,_=cv2.connectedComponentsWithStats(m);
big=np.isin(l,[i for i in range(1,n) if st[i,4]>400000]).astype(np.uint8);big=cv2.morphologyEx(big,cv2.MORPH_CLOSE,np.ones((61,61)));scalp=np.clip(bl(big.astype(np.float32),10),0,1)
ss=lambda a,b,v:np.clip((v-a)/(b-a),0,1)**2*(3-2*np.clip((v-a)/(b-a),0,1))
# the strip under the hairline: from the scalp to where the clean forehead begins, temples included
edge=np.interp(Y[:,0],[290,310,330,350,400,440,500,540,560,580,600,612],[690,680,630,525,503,498,498,512,535,585,640,690])[:,None]
strip=(1-ss(-16,8,X-edge))*ss(288,300,Y)*(1-ss(612,622,Y))*(X>385);M=np.clip(strip*(1-scalp),0,1)
clean=((X>500)&(X<548)&(Y>365)&(Y<535)|(X>560)&(X<640)&(Y>322)&(Y<338)|(X>560)&(X<600)&(Y>560)&(Y<590)).astype(np.float32)
clean*=(c.mean(2)>np.percentile(c.mean(2)[(X>505)&(X<545)&(Y>380)&(Y<520)],25))
sm=lambda a,k:cv2.resize(cv2.GaussianBlur(cv2.resize(a,(512,512),interpolation=cv2.INTER_AREA),(0,0),k),(4096,4096),interpolation=cv2.INTER_CUBIC)
w=sm(clean,30)+1e-5;ref=np.dstack([sm(c[...,i]*clean,30)/w for i in range(3)])
rng=np.random.default_rng(3);g=bl(rng.normal(size=c.shape[:2]).astype(np.float32),1.6);g/=g.std();g2=bl(rng.normal(size=c.shape[:2]).astype(np.float32),14);g2/=g2.std();fill=ref+(g*1.5+g2*1.8)[...,None]
o=c*(1-M[...,None])+fill*M[...,None]
# what is left of shadows and spots on the forehead itself
F=ss(470,500,X)*(1-ss(545,556,X))*ss(345,365,Y)*(1-ss(535,555,Y));d=np.clip(ref-bl(o,3),0,None);o+=d*(F*.85)[...,None]
# freckles: half as strong
E=np.zeros_like(F)
for x0,x1,y0,y1 in((640,745,345,402),(640,745,478,548),(612,716,424,466)):E=np.maximum(E,ss(x0-8,x0+8,X)*(1-ss(x1-8,x1+8,X))*ss(y0-6,y0+6,Y)*(1-ss(y1-6,y1+6,Y)))
o+=np.clip(bl(o,16)-bl(o,1.2),0,None)*(E*.6)[...,None]
o=np.clip(o,0,255).astype(np.uint8)
def put(a,name,s,q):cv2.imwrite(P+name,a if a.shape[0]==s else cv2.resize(a,(s,s),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,q])
put(o,'head_color_high.webp',4096,int(sys.argv[1]));put(o,'head_color_low.webp',2048,int(sys.argv[2]))
n_=git('head_normal_high.webp').astype(np.float32);A=np.clip(np.maximum(strip,scalp*(X>385)*(Y>280)*(Y<620)),0,1);A=bl(A,8)[...,None];n_=n_*(1-A)+np.array([255,128,128],np.float32)*A;put(np.clip(n_,0,255).astype(np.uint8),'head_normal_high.webp',4096,int(sys.argv[3]));put(np.clip(n_,0,255).astype(np.uint8),'head_normal_low.webp',1024,int(sys.argv[4]))
v=lambda a:cv2.resize(a[1000:2350,1350:3000],None,fx=.65,fy=.65);cv2.imwrite('sk.jpg',np.hstack([v(c.astype(np.uint8)),v(o)]))
