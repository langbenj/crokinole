"""Hair that is no shell: which way every point's strands run and how free it is (_LOCK: way xyz, freedom w), and new cards of loose strands: over the locks, across the hairline, flying off.
  node tools/people-pack/pack.mjs --plain in.glb;  python3 strands.py ray|vera|milo in.glb out.glb hair_color.webp [share of cards];  node tools/people-pack/pack.mjs out.glb
Always from a file that has not been through here (git show 483dee3:packages/client/public/models/people/...). A card's _SHADE below zero: no strands, a veil of that much shade on the scalp."""
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from g import *
from PIL import Image
from scipy.ndimage import gaussian_filter,sobel
from scipy.spatial import cKDTree
who,src,out,pic=sys.argv[1:5];share=float(sys.argv[5]) if len(sys.argv)>5 else 1;R=np.random.default_rng(11);U=R.uniform
nrm=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
g=G(src);H=g.mesh('hair');A=H['attributes'];P=g.get(A['POSITION']);N=nrm(g.get(A['NORMAL']));T=g.get(A['TEXCOORD_0']);F=g.view(H['indices'])[:,0].reshape(-1,3).astype(int)
if who=='ray': # a tail of the shell hung down over his collar
    cut=(P[F][:,:,1].min(1)<1.549)&(P[F][:,:,2].mean(1)<-.05);F=F[~cut]
S=g.mesh('skin');SP=g.get(S['attributes']['POSITION']);SN=nrm(g.get(S['attributes']['NORMAL']));SF=g.view(S['indices'])[:,0].reshape(-1,3).astype(int)
# ---- which way the strands run: the lines in the picture, carried over to the mesh and evened out over a few millimeters
im=np.asarray(Image.open(pic).convert('L'),float)/255;h,w=im.shape;wrap='wrap' if who=='vera' else 'nearest'
im=gaussian_filter(im,1,mode=wrap);gx,gy=sobel(im,1,mode=wrap),sobel(im,0,mode=wrap);sg=w/(700 if who!='milo' else 900);xx,yy,xy=(gaussian_filter(a,sg,mode=wrap) for a in(gx*gx,gy*gy,gx*gy))
uc=T[F].mean(1);ix=(uc[:,0]*w).astype(int)%w;iy=(uc[:,1]*h).astype(int)%h;a=.5*np.arctan2(2*xy[iy,ix],xx[iy,ix]-yy[iy,ix])+np.pi/2;co=np.hypot(xx-yy,2*xy)[iy,ix]/(xx+yy+1e-9)[iy,ix]
e1,e2=P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]];d1,d2=T[F[:,1]]-T[F[:,0]],T[F[:,2]]-T[F[:,0]];det=d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0];det=np.where(abs(det)<1e-12,1e-12,det)[:,None]
Pu,Pv=(e1*d2[:,1:]-e2*d1[:,1:])/det,(e2*d1[:,:1]-e1*d2[:,:1])/det;way=nrm(Pu*(np.cos(a)/w)[:,None]+Pv*(np.sin(a)/h)[:,None]);C=P[F].mean(1);fn=nrm(np.cross(e1,e2));area=np.linalg.norm(np.cross(e1,e2),axis=1)/2
fn*=np.sign((fn*N[F].mean(1)).sum(1))[:,None];ct=cKDTree(C)
def even(q,n,k):
    d,i=ct.query(q,k);W=(np.exp(-(d/.003)**2)+1e-3)*area[i]*co[i]*np.clip((fn[i]*n[:,None]).sum(2),0.02,1);M=np.einsum('ab,abc,abd->acd',W,way[i],way[i]);M-=np.trace(M,axis1=1,axis2=2)[:,None,None]*2*n[:,:,None]*n[:,None,:];return np.linalg.eigh(M)[1][:,:,2]
wv=np.concatenate([even(P[i:i+8000],N[i:i+8000],14 if who=='vera' else 24) for i in range(0,len(P),8000)])
top=P[:,1].max();crown=np.array({'ray':[-.004,top,-.035],'milo':[0,top,-.03],'vera':[0,top,-.02]}[who])
if who=='ray': # combed away from the parting and the whorl; where these lie in the picture
    B=np.array([[.585,.25],[.585,.46],[.53,.54]]);best=np.full(len(T),9.);frm=np.zeros_like(T)
    for p0,p1 in zip(B[:-1],B[1:]):
        t=np.clip(((T-p0)@(p1-p0))/((p1-p0)@(p1-p0)),0,1)[:,None];q=p0+t*(p1-p0);d=np.linalg.norm(T-q,axis=1);k=d<best;best[k]=d[k];frm[k]=q[k]
    d=T-frm;fu=np.zeros((len(P),3));
    for c in range(3):np.add.at(fu,F[:,c],Pu*d[F[:,c],:1]+Pv*d[F[:,c],1:])
    ref=nrm(fu)
elif who=='vera':ref=np.zeros_like(P);[np.add.at(ref,F[:,c],-Pv) for c in range(3)];ref=nrm(ref)
else:ref=nrm(P-crown)+np.array([0,-.5,0])
wv*=np.where((wv*ref).sum(1)<0,-1,1)[:,None]
# ---- how free: 0 on the scalp, 1 where it lies farthest from it, or at the end of a cord as far as nothing holds it there
def onskin(k,seed):
    a=np.linalg.norm(np.cross(SP[SF[:,1]]-SP[SF[:,0]],SP[SF[:,2]]-SP[SF[:,0]]),axis=1);r=np.random.default_rng(seed);i=r.choice(len(SF),k,p=a/a.sum());b=r.dirichlet([1,1,1],k)[:,:,None];return (SP[SF[i]]*b).sum(1),nrm((SN[SF[i]]*b).sum(1))
sq,sn=onskin(160000,3);k=sq[:,1]>P[:,1].min()-.01;sq,sn=sq[k],sn[k];st=cKDTree(sq);off=st.query(P)[0]
jn=[g.j['nodes'][k]['name'] for k in g.j['skins'][0]['joints']];J=g.view(A['JOINTS_0']);W=g.get(A['WEIGHTS_0']);hd=np.where(J==jn.index('head'),W,0).sum(1)
if who=='vera':free=sm(.12,.75,(1-T[:,1])/9.2)*(.15+.85*hd)
else:
    f=np.clip((off-.0015)/{'ray':.014,'milo':.020}[who],0,1);d,i=cKDTree(P).query(P,16);free=(f[i]*np.exp(-(d/.004)**2)).sum(1)/np.exp(-(d/.004)**2).sum(1);free*=sm(.0008,.003,off)
lock=lambda t,f:np.round(np.c_[nrm(t)*7,np.clip(f,0,1)*31]).astype(np.int8) # small numbers pack small: sway.ts FREE makes them whole again
# ---- cards
O=np.array([0,{'ray':1.63,'milo':1.235,'vera':1.56}[who],-.02]);RR=.09
ho=(N*(P-O)).sum(1)>0;hp=np.r_[P[ho],C[(fn*(C-O)).sum(1)>0]];hn=np.r_[N[ho],fn[(fn*(C-O)).sum(1)>0]];cw=wv[F[:,0]];cw=nrm(cw+wv[F[:,1]]+wv[F[:,2]]);hw=np.r_[wv[ho],cw[(fn*(C-O)).sum(1)>0]];hf=np.r_[free[ho],free[F].mean(1)[(fn*(C-O)).sum(1)>0]]
unit=lambda p:nrm(p-O)*RR;hr=np.linalg.norm(hp-O,axis=1);sr=np.linalg.norm(sq-O,axis=1);hd_t,sk_t=cKDTree(unit(hp)),cKDTree(unit(sq))
def outer(p):
    """The outermost of hair and skin in this direction: how far from the middle, normal, way of the strands, freedom, and how far sideways the next hair is."""
    q=unit(p);d,i=hd_t.query(q,10);r=np.where(d<np.maximum(.0022,d[:,:1]+1e-6),hr[i],-1);j=r.argmax(1);b=i[np.arange(len(p)),j];ds,s=sk_t.query(q,3);rs=np.where(ds[:,0]<.004,sr[s].max(1),0);bare=d[:,0];on=(rs==0)|(bare<.0022)&(hr[b]>rs-.0005);return np.where(on,hr[b],rs),np.where(on[:,None],hn[b],sn[s[:,0]]),hw[b],np.where(on,hf[b],0),np.where(on,0,np.maximum(bare,.0022))
V={k:[] for k in('p','n','t','s','l','f')};nv=0;base=lambda c,r:(np.array([.0075,.2425])+.25*c,(.496,.006) if r==0 else (.996,.506))
def card(p,n,w,wide,cell,tone,fr):
    """p, n, w: points, normals and ways along it, (cards, steps, 3)"""
    global nv;ok=p[:,:,1].min(1)>P[F.ravel(),1].min()-(.003 if who!='vera' else 9);p,n,w,wide,cell,tone,fr=(a[ok] for a in(p,n,w,wide,cell,tone,fr));m,s,_=p.shape;side=nrm(np.cross(w,n))*(wide[:,None,None]/2)
    u=np.array([base(c%4,c//4)[0] for c in cell]);fl=R.random(m)<.5;u[fl]=u[fl][:,::-1];v=np.array([base(c%4,c//4)[1] for c in cell]);t=np.linspace(0,1,s);vv=v[:,:1]+(v[:,1:]-v[:,:1])*t
    q=np.stack([p-side,p+side],2).reshape(-1,3);V['p'].append(q);V['n'].append(np.repeat(n,2,1).reshape(-1,3));V['l'].append(lock(np.repeat(w,2,1).reshape(-1,3),np.repeat(fr,2,1).reshape(-1)));V['t'].append(np.stack([np.broadcast_to(u[:,None],(m,s,2)),np.repeat(vv[:,:,None],2,2)],-1).reshape(-1,2));V['s'].append(np.repeat(tone,2*s))
    b=nv+np.arange(m)[:,None]*2*s+np.arange(s-1)[None]*2;b=b.reshape(-1);V['f'].append(np.stack([b,b+1,b+3,b,b+3,b+2],1).reshape(-1,3));nv+=2*m*s
def trace(p0,L,s,lift,sink,stray,sgn=None,drop=.5,lead=None):
    """Follows the hair from p0, L metres in s steps; lift: height at the tip; stray: how far it leaves the way of the others; drop: how steeply it may go down where the hair under it ends."""
    m=len(p0);far=.0022 if lead is None else .0012;st_=(L/(s-1))[:,None];pp,nn,ww,ff=[],[],[],[];r,n,w,f,b=outer(p0);w=w*(1 if sgn is None else sgn[:,None]);dirn=nrm(p0-O);w=w if lead is None else nrm(w*.6+lead);was=w;turn=np.zeros((m,3))
    for i in range(s):
        t=i/(s-1);
        if i:
            r2,n2,w2,f2,b=outer(p);w2=w2*np.where((w2*was).sum(1)<0,-1,1)[:,None];w=nrm(np.where((b>.002)[:,None],was,.45*was+.55*w2));r=np.maximum(r2,r-drop*st_[:,0]);f=np.maximum(f2,f*.9);n=nrm(.4*n+.6*n2);dirn=nrm(p-O)
        turn=turn+stray[:,None]*R.normal(size=(m,3));w=nrm(w+turn);w=nrm(w-n*(w*n).sum(1)[:,None]*.9);h=-sink*(1-t)**4+lift*t**1.7+.0004;q=O+dirn*(r[:,None])+n*h[:,None];pp.append(q);nn.append(n);ww.append(w);ff.append(f);was=w;p=O+dirn*r[:,None]+w*st_
    p,n,w,f=(np.stack(x,1) for x in(pp,nn,ww,ff));d=np.gradient(p,axis=1);return p,n,nrm(d),np.clip(np.maximum.accumulate(f,1)+np.clip(lift,0,.01)[:,None]*30*np.linspace(0,1,s)[None]**2*(f+.15),0,1)
kn=lambda n:int(round(n*share))
def seeds(n,k):
    a=area*np.clip((fn*nrm(C-O)).sum(1),0,1)*k;i=R.choice(len(F),n,p=a/a.sum());return (P[F[i]]*R.dirichlet([1,1,1],n)[:,:,None]).sum(1)
if who!='vera':
    # the edge of the hair: skin with hair beside it but none over it. Where the hair grows away from there its roots stand in the skin; where it comes down to it, its tips lie over it
    front=sq[:,1]>P[:,1].min()-.004;q=sq[front];_,_,w0,_,b=outer(q);ear=np.abs(q[:,0])>{'ray':.084,'milo':.083}[who];rim=(b>.0021)&(b<(.012 if who=='ray' else .0042))&~ear;q,b,w0=q[rim],b[rim],w0[rim]
    near=O+0*q;_,i=hd_t.query(unit(q));toh=nrm(hp[i]-q);into=(w0*toh).sum(1);full=dict(ray=1,milo=1)[who]
    low=q[:,1]<{'ray':1.665,'milo':1.28}[who]
    if who=='ray':
        k=np.nonzero(~low)[0];pr=np.exp(-np.maximum(b[k]-.0022,0)/.0022);m=kn(1050);k=R.choice(k,m,p=pr/pr.sum());sg_=np.where(into[k]>-.25,1,-1);w=w0[k]*sg_[:,None]
        p0=q[k]+toh[k]*(U(0,.007,m)*(R.random(m)<.65))[:,None];r_,_,w1,_,_=outer(p0);p,n,w,f=trace(O+nrm(p0-O)*r_[:,None],U(.016,.036,m),6,U(.0003,.0018,m),np.full(m,.0005),U(.02,.08,m),sgn=np.sign((w1*w).sum(1)+1e-6),lead=toh[k]);card(p,n,w,U(.0022,.0045,m),R.choice([0,1,1,4,5,2],m),U(.62,1.1,m),f)
    # tips over the skin: temples, sideburns, round the ear, nape
    if who=='milo':low&=(q[:,2]<.045)|(np.abs(q[:,0])>.068) # over the forehead his locks hang free: nothing grows there
    k=np.nonzero(low)[0];pr=np.exp(-np.maximum(b[k]-.0022,0)/.002);m=kn(540 if who=='ray' else 330);k=R.choice(k,m,p=pr/pr.sum());L=U(.012,.024,m);back=q[k]-0;dn=np.where((into[k]>0)[:,None],-w0[k],w0[k]);p0=q[k]-dn*(L*(U(.55,.9,m) if who=='ray' else U(.8,1.0,m)))[:,None]
    r,_,w1,_,_=outer(p0);p,n,w,f=trace(O+nrm(p0-O)*r[:,None],L,5,U(.0001,.0009,m),np.full(m,.0002),U(.02,.10,m),sgn=np.sign((w1*dn).sum(1)+1e-6));card(p,n,w,U(.002,.004,m),R.choice([0,1,4,5,2],m),U(.62,1.0,m),f)
    # over the locks
    if who=='ray':
        m=kn(1130);p,n,w,f=trace(seeds(m,1),U(.022,.055,m),6,U(.0004,.0028,m),np.full(m,.0006),U(.01,.07,m),drop=2);card(p,n,w,U(.003,.0062,m),R.choice([1,2,3,5,6,7],m),U(.72,1.28,m),f)
        m=kn(190);p,n,w,f=trace(seeds(m,sm(1.67,1.73,C[:,1])+.12),U(.02,.045,m),6,U(.0015,.0065,m),np.zeros(m),U(.04,.16,m),drop=1.2);card(p,n,w,U(.003,.007,m),R.choice([0,0,4,1],m),U(.8,1.3,m),f)
    else:
        face=1-sm(.03,.05,C[:,2])*sm(1.318,1.30,C[:,1]);m=kn(1000);p,n,w,f=trace(seeds(m,.25+.75*face),U(.014,.034,m),6,U(.0004,.0034,m),np.full(m,.0006),U(.02,.12,m),drop=.35);card(p,n,w,U(.0028,.0058,m),R.choice([1,2,3,5,6,7],m),U(.72,1.4,m),f)
        fringe=sm(.03,.05,C[:,2])*sm(1.312,1.300,C[:,1])*(free[F].mean(1)>.25);m=kn(230);p,n,w,f=trace(seeds(m,fringe),U(.008,.014,m),5,U(-.0002,.0010,m),np.full(m,.0004),U(.02,.14,m),drop=.15);card(p,n,w,U(.002,.0042,m),R.choice([1,4,5,2],m),U(.7,1.3,m),f) # the ends of the locks over the forehead, which stopped as if cut with a knife
        m=kn(280);p,n,w,f=trace(seeds(m,face*(sm(1.27,1.32,C[:,1])+.3)),U(.014,.036,m),6,U(.003,.011,m),np.zeros(m),U(.12,.38,m),drop=.2);card(p,n,w,U(.003,.007,m),R.choice([0,0,4,1],m),U(.8,1.4,m),f)
    # and the shade that hair throws on the scalp, as a veil on the skin itself: it ends in nothing
    near=cKDTree(hp[st.query(hp)[0]<.004]);d=near.query(SP)[0];al={'ray':.62,'milo':.6}[who]*np.exp(-(np.maximum(d-.0006,0)/.0036)**1.4);al[np.abs(SP[:,0])>{'ray':.086,'milo':.084}[who]]=0;al*=sm(.02,.06,al);k=(al[SF].max(1)>.015)&(SP[SF][:,:,1].min(1)>P[:,1].min()-.012);ids,inv=np.unique(SF[k],return_inverse=True)
    veil=dict(p=SP[ids]+SN[ids]*.00022,n=SN[ids],t=np.full((len(ids),2),.13),s=-np.maximum(al[ids],1e-3),l=lock(np.tile([0.,1,0],(len(ids),1)),np.zeros(len(ids))),f=inv.reshape(-1,3))
    V['f']=[x+len(ids) for x in V['f']]
    for k_ in V:V[k_].insert(0,veil[k_])
    J_=W_=None
else: # frizz: short curled hairs that have worked loose from the winding, and a few longer ones on top
    def loose(m,k,L,rise,wide,cells,curl,s=4):
        a=area*k;i=R.choice(len(F),m,p=a/a.sum());p=C[i];n=fn[i];t=cw[i];out_=nrm(np.c_[p[:,0],0*p[:,0],p[:,2]+.02]);d=nrm(t+n*rise[:,None]+R.normal(size=(m,3))*.35);q=[p-n*.0004];st_=(L/(s-1))[:,None];dd=[d];ax=nrm(R.normal(size=(m,3)))
        for _ in range(s-1):q.append(q[-1]+d*st_);d=nrm(d+np.cross(ax,d)*curl[:,None]+np.array([0,-.10,0]));dd.append(d)
        nn=np.repeat(nrm(n+.6*out_)[:,None],s,1);card(np.stack(q,1),nn,np.stack(dd,1),wide,cells,U(.8,1.7,m),np.repeat(free[F[i,0]][:,None],s,1));return i
    vis=np.clip((fn*nrm(np.c_[C[:,0],.35*(C[:,1]-1.55),C[:,2]+.02])).sum(1)-.1,0,1);face=(C[:,2]>.055)&(np.abs(C[:,0])<.075)&(C[:,1]<1.66);vis=np.where(face,0,vis);I=[]
    m=kn(1700);I.append(loose(m,vis,U(.005,.013,m),U(.12,.6,m),U(.0025,.005,m),R.choice([0,1,4,5],m),U(.2,.7,m)));m=kn(130);I.append(loose(m,vis*(sm(1.60,1.66,C[:,1])+.12),U(.014,.028,m),U(.2,.7,m),U(.002,.004,m),np.zeros(m,int),U(.3,.8,m),5))
    # and where every cord begins: the hair round it, drawn together into it. Without it the cords stood on the head like pegs
    rs,rn,rw,ro=[],[],[],[];lo=T[:,1]>.86;seen=np.zeros(len(P),bool);pt=cKDTree(P)
    for a in np.nonzero(lo)[0]:
        if seen[a]:continue
        ring=[k for k in pt.query_ball_point(P[a],.016) if lo[k]];seen[ring]=True;c0=P[ring].mean(0);rad=np.linalg.norm(P[ring]-c0,axis=1).mean();nx=[k for k in pt.query_ball_point(c0,.022) if .35<T[k,1]<.7]
        if not nx:continue
        ax=nrm(P[nx].mean(0)-c0);_,si=st.query(c0);sp,sN=sq[si],sn[si];tn=nrm(ax-sN*(ax@sN));sd=np.cross(sN,tn)
        for t in np.linspace(-2.3,2.3,kn(7) if share<1 else 7)+R.normal(size=max(1,kn(7) if share<1 else 7))*.12:
            dr=-tn*np.cos(t)+sd*np.sin(t);dr=nrm(dr);p0=sp+dr*U(.006,.0105);_,j=st.query(p0);p0=sq[j]+sn[j]*.0003;e=c0+ax*U(.007,.012);oo=nrm(dr-ax*(dr@ax));p3=e+oo*rad*1.04;p1=.5*(p0+c0+oo*rad)+sN*.0012;p2=c0+ax*.0025+oo*rad*1.05
            rs.append(np.stack([p0,p1,p2,p3]));rn.append(nrm(np.stack([sn[j],nrm(sn[j]+oo),oo,oo])));rw.append(nrm(np.gradient(np.stack([p0,p1,p2,p3]),axis=0)));ro.append(nx[0])
    rs,rn,rw=map(np.array,(rs,rn,rw));m=len(rs);card(rs,rn,rw,U(.0012,.0026,m),R.choice([0,1,4,5],m),U(.45,.8,m),np.zeros((m,4)));print('roots of cords',m)
    ns=[4]*len(I[0])+[5]*len(I[1])+[4]*m;own=np.repeat(np.r_[F[np.concatenate(I),0],ro].astype(int),np.array(ns)*2);J_,W_=np.array(J)[own],np.array(g.view(A['WEIGHTS_0']))[own]
X={k:np.concatenate(v) for k,v in V.items()}
if J_ is None:J_=np.zeros((len(X['p']),4),np.uint8);J_[:,0]=jn.index('head');W_=np.zeros((len(X['p']),4),np.uint8);W_[:,0]=255
# ---- into the file
def add(x,typ,norm=False,target=34962):
    x=np.ascontiguousarray(x);b=x.reshape(len(x),-1);st_=b.shape[1]*b.dtype.itemsize;pad=-st_%4 if target==34962 else 0
    if pad:b=np.pad(b.view(np.uint8).reshape(len(b),-1),((0,0),(0,pad)))
    while len(g.b)%4:g.b.append(0)
    v=dict(buffer=0,byteOffset=len(g.b),byteLength=b.nbytes,target=target);
    if target==34962:v['byteStride']=st_+pad
    g.b+=b.tobytes();g.j['bufferViews'].append(v);a=dict(bufferView=len(g.j['bufferViews'])-1,componentType=next(k for k,d in CT.items() if x.dtype==d),count=len(x),type=typ)
    if norm:a['normalized']=True
    if x.dtype==np.float32 and typ=='VEC3':a['min'],a['max']=[float(q) for q in x.min(0)],[float(q) for q in x.max(0)]
    g.j['accessors'].append(a);g.j['buffers'][0]['byteLength']=len(g.b);return len(g.j['accessors'])-1
A['_LOCK']=add(lock(wv if who!='vera' else 0*wv,free),'VEC4',True)
if who=='ray':H['indices']=add(F.astype(np.uint16).reshape(-1),'SCALAR',target=34963)
if who=='vera':
    g.j['materials'].append({**g.j['materials'][H['material']],'name':'haircard'});g.j['meshes'].append(dict(name='haircard',primitives=[dict(attributes={},indices=0,material=len(g.j['materials'])-1)]));hn_=g.node('hair');node={k:v for k,v in hn_.items()};node.update(name='haircard',mesh=len(g.j['meshes'])-1);g.j['nodes'].append(node);i=g.j['nodes'].index(hn_)
    for n_ in [*g.j['nodes'],*g.j['scenes']]:
        for key in('children','nodes'):
            if i in n_.get(key,[]):n_[key].append(len(g.j['nodes'])-1)
c=g.mesh('haircard');c['attributes']=dict(POSITION=add(X['p'].astype(np.float32),'VEC3'),NORMAL=add(np.round(nrm(X['n'])*15).astype(np.int8),'VEC3',True),TEXCOORD_0=add(np.round(X['t']*255).astype(np.uint8),'VEC2',True),JOINTS_0=add(J_.astype(np.uint8),'VEC4'),WEIGHTS_0=add(W_.astype(np.uint8),'VEC4',True),_SHADE=add(X['s'].astype(np.float32),'SCALAR'),_LOCK=add(X['l'],'VEC4',True))
c['indices']=add(X['f'].astype(np.uint32 if len(X['p'])>65535 else np.uint16).reshape(-1),'SCALAR',target=34963);g.save(out)
print(who,'cards',len(X['f']),'triangles',len(X['p']),'points; free',np.percentile(free,[0,10,50,90,100]).round(2),'coherence',co.mean().round(2))
