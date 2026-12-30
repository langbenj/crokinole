/**
 * A picture drawn smaller, brought up to the size of the screen: the last pass but one, and the sharpening in the last. Only this one picture is looked at and never
 * an earlier one, so nothing trails behind a disc. After the ideas of AMD's FSR 1 (EASU and RCAS).
 */

/** Round each new pixel the twelve nearest old ones say which way an edge runs; the kernel is drawn out along it and thin across, and never leaves the range of the four nearest. */
export const UPSCALE = `varying vec2 vUv; uniform sampler2D tC; uniform vec2 size; ivec2 most;
  vec3 at(ivec2 p){ return texelFetch(tC,clamp(p,ivec2(0),most),0).rgb; }
  float lu(vec3 c){ return c.g+.5*(c.r+c.b); }
  // the slope at one old pixel, from its upper, left, right and lower neighbors, and how much it looks like an edge
  void lean(inout vec2 dir,inout float edge,float w,float a,float b,float c,float d,float e){
    vec2 g=vec2(d-b,e-a), k=clamp(abs(g)/max(vec2(max(abs(d-c),abs(c-b)),max(abs(e-c),abs(c-a))),vec2(1e-5)),0.,1.); dir+=g*w; edge+=dot(k*k,vec2(w)); }
  void add(inout vec4 s,vec2 o,vec2 dir,vec2 len,float lob,float far,vec3 c){
    vec2 v=vec2(dot(o,dir),dot(o,vec2(-dir.y,dir.x)))*len; float d=min(dot(v,v),far), b=.4*d-1., a=lob*d-1.; s+=vec4(c,1.)*((1.5625*b*b-.5625)*a*a); }
  void main(){ most=ivec2(size)-1; vec2 p=vUv*size-.5, f=floor(p); ivec2 i=ivec2(f); p-=f;
    vec3 b=at(i+ivec2(0,-1)),c=at(i+ivec2(1,-1)),e=at(i+ivec2(-1,0)),m=at(i),g=at(i+ivec2(1,0)),h=at(i+ivec2(2,0)),l=at(i+ivec2(-1,1)),j=at(i+ivec2(0,1)),k=at(i+ivec2(1,1)),q=at(i+ivec2(2,1)),n=at(i+ivec2(0,2)),o=at(i+ivec2(1,2));
    float B=lu(b),C=lu(c),E=lu(e),M=lu(m),G=lu(g),H=lu(h),L=lu(l),J=lu(j),K=lu(k),Q=lu(q),N=lu(n),O=lu(o); vec2 dir=vec2(0.); float edge=0.;
    lean(dir,edge,(1.-p.x)*(1.-p.y),B,E,M,G,J); lean(dir,edge,p.x*(1.-p.y),C,M,G,H,K); lean(dir,edge,(1.-p.x)*p.y,M,L,J,K,N); lean(dir,edge,p.x*p.y,G,J,K,Q,O);
    float r=dot(dir,dir); dir=r<3e-5?vec2(1.,0.):dir*inversesqrt(r); edge*=.5; edge*=edge;
    vec2 len=vec2(1.+(1./max(abs(dir.x),abs(dir.y))-1.)*edge,1.-.5*edge); float lob=.5-.29*edge, far=1./lob; vec4 s=vec4(0.);
    add(s,vec2(0.,-1.)-p,dir,len,lob,far,b); add(s,vec2(1.,-1.)-p,dir,len,lob,far,c); add(s,vec2(-1.,0.)-p,dir,len,lob,far,e); add(s,-p,dir,len,lob,far,m); add(s,vec2(1.,0.)-p,dir,len,lob,far,g); add(s,vec2(2.,0.)-p,dir,len,lob,far,h);
    add(s,vec2(-1.,1.)-p,dir,len,lob,far,l); add(s,vec2(0.,1.)-p,dir,len,lob,far,j); add(s,vec2(1.,1.)-p,dir,len,lob,far,k); add(s,vec2(2.,1.)-p,dir,len,lob,far,q); add(s,vec2(0.,2.)-p,dir,len,lob,far,n); add(s,vec2(1.,2.)-p,dir,len,lob,far,o);
    gl_FragColor=vec4(clamp(s.rgb/s.a,min(min(m,g),min(j,k)),max(max(m,g),max(j,k))),1.); }`;

/** sharp(): as much as the four neighbors leave room for before black or white is reached, less where a pixel stands alone (noise, pores), and nothing at how = 0. */
export const SHARPEN = `vec3 sharp(sampler2D t,ivec2 p,float how){ vec3 e=texelFetch(t,p,0).rgb; if(how<=0.) return e; ivec2 z=textureSize(t,0)-1;
    vec3 b=texelFetch(t,clamp(p+ivec2(0,-1),ivec2(0),z),0).rgb,d=texelFetch(t,clamp(p+ivec2(-1,0),ivec2(0),z),0).rgb,f=texelFetch(t,clamp(p+ivec2(1,0),ivec2(0),z),0).rgb,h=texelFetch(t,clamp(p+ivec2(0,1),ivec2(0),z),0).rgb;
    vec3 lo=min(min(b,d),min(f,h)), hi=max(max(b,d),max(f,h)), k=max(-min(lo,e)/max(4.*hi,vec3(1e-4)),(1.-max(hi,e))/min(4.*lo-4.,vec3(-1e-4)));
    const vec3 L=vec3(.5,1.,.5); float n=dot(b+d+f+h,L)*.25-dot(e,L), wide=dot(max(hi,e)-min(lo,e),L); n=1.-.5*clamp(abs(n)/max(wide,1e-4),0.,1.); // 1 on a slope, one half where it stands alone
    float w=clamp(max(k.r,max(k.g,k.b)),-.1875,0.)*how*n; return clamp((e+(b+d+f+h)*w)/(1.+4.*w),0.,1.); }`;
