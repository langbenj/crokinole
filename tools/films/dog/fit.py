import json,numpy as np
from playwright.sync_api import sync_playwright
L=[((411,349),(467,347),3),((575,349),(632,374),3),((487,440),(546,455),3),((442,309),(507,312),2),((545,311),(611,328),2),((487,552),(539,573),1.5),((314,411),(342,409),.6),((695,418),(729,455),.6),((276,297),(311,295),.6),((734,297),(779,360),.6),((406,703),(419,747),1),((370,578),(378,590),1),((636,520),(648,582),1),((407,815),(417,853),1.5),((730,838),(737,868),1.5),((545,780),(555,830),1),((865,520),(865,520),1),((585,825),(598,855),1)]
fid=np.load('/tmp/ras.npz')['fid'];F=np.load('/tmp/dogp.npz')['F'];pts=[]
for f,m,w in L:
    x,y=int(m[0]/.85+400),int(m[1]/.85);best=None
    for r in range(0,40):
        q=fid[max(0,y-r):y+r+1,max(0,x-r):x+r+1];q=q[q>=0]
        if len(q):best=int(q[len(q)//2]);break
    pts.append([f[0]/.85+400,f[1]/.85,int(F[best][0]) if best is not None else -1,w])
print([p[2] for p in pts]);pts=[p for p in pts if p[2]>=0]
JS=open('/tmp/exp.py').read().split('JS="""')[1].split('d.scene.updateMatrixWorld(true);const D')[0]+"""
const FX=window.__dogplace.first,dog=S.debug.scene;let sk;d.scene.getObjectByName('rottweiler').traverse(o=>{if(o.isSkinnedMesh)sk=o});
const V=d.view.cam.position.clone(),A4=d.view.cam.matrixWorld.clone(),inv=d.scene.getObjectByName('film-dog').parent.matrix.clone().invert(),h=2*1.15*Math.tan(38.65*Math.PI/360);
const K=[['x'],['z'],['yaw'],['size'],...['chest','neck','head'].flatMap(n=>[[n,0],[n,1],[n,2]])],b0=JSON.parse(JSON.stringify(FX)),x0=[b0.at.x,b0.at.z,b0.at.yaw,b0.at.size,...['chest','neck','head'].flatMap(n=>b0.turn[n])],step=[.01,.01,.02,.01,...Array(9).fill(.02)],reg=[1,1,1,20,...Array(9).fill(3)];
const place=window.__dogplace;const ev=x=>{FX.at.x=x[0];FX.at.z=x[1];FX.at.yaw=x[2];FX.at.size=x[3];for(const n of ['chest','neck','head'])FX.turn[n]=[0,0,0];K.forEach((k,i)=>{if(k[1]!==undefined)FX.turn[k[0]][k[1]]=x[i]});place();d.step(1e-6);d.scene.updateMatrixWorld(true);sk.skeleton.update();const r=[];for(const [fx,fy,v,w] of P){V.fromBufferAttribute(sk.geometry.attributes.position,v);const e=new Float64Array(16),g=sk.geometry.attributes;for(let k=0;k<4;k++){const bw=g.skinWeight.getComponent(v,k),b=g.skinIndex.getComponent(v,k)*16;for(let q=0;q<16;q++)e[q]+=bw*sk.skeleton.boneMatrices[b+q]}A4.fromArray(e).premultiply(sk.bindMatrixInverse).multiply(sk.bindMatrix).premultiply(sk.matrixWorld);V.applyMatrix4(A4).applyMatrix4(inv);const z=1.15-V.z;r.push(w*((V.x*1.15/z/(h*16/9)+.5)*2048-fx)/10,w*((.5-V.y*1.15/z/h)*1152-fy)/10)}x.forEach((q,i)=>r.push(reg[i]*(q-x0[i])));return r};
let x=[...x0];const cost=r=>r.reduce((a,b)=>a+b*b,0);let r=ev(x);const log=[cost(r)];
for(let it=0;it<12;it++){const n=x.length,J=x.map((_,i)=>{const y=[...x];y[i]+=step[i];return ev(y).map((q,k)=>(q-r[k])/step[i])});const A=J.map(a=>J.map(b=>a.reduce((s,q,k)=>s+q*b[k],0))),g=J.map(a=>-a.reduce((s,q,k)=>s+q*r[k],0));for(let i=0;i<n;i++)A[i][i]*=1.02;
for(let i=0;i<n;i++){const p=A[i][i];for(let j=i+1;j<n;j++){const f=A[j][i]/p;for(let k=i;k<n;k++)A[j][k]-=f*A[i][k];g[j]-=f*g[i]}}const dx=Array(n).fill(0);for(let i=n-1;i>=0;i--){let s=g[i];for(let k=i+1;k<n;k++)s-=A[i][k]*dx[k];dx[i]=s/A[i][i]}let t=1,y,q;do{y=x.map((v,i)=>v+t*dx[i]);q=ev(y);t/=2}while(cost(q)>cost(r)&&t>.02);if(cost(q)>=cost(r))break;x=y;r=q;log.push(cost(r))}
ev(x);return {x,log,res:P.map((p,i)=>[Math.round(r[2*i]*10/p[3]),Math.round(r[2*i+1]*10/p[3])])}}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
    g=b.new_page(viewport={'width':640,'height':360});g.on('pageerror',lambda e:print('PE',e,flush=True));g.goto('http://localhost:5220/?picture=high',timeout=200000);g.wait_for_function("window.__crok&&__crok.booted",timeout=200000)
    r=g.evaluate(JS.replace('async()=>{','async(P)=>{',1),pts);print(json.dumps(r));b.close()
