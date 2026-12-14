/* ======== WebGL 繪製層（單一 WebGL context，不用外部函式庫）========
   1) 背景：以光線追蹤計算的水面／水下空間（反射、折射、Snell 窗、光束、焦散），可開「虹膜孔」露出下方 iframe
   2) 主粒子：兩組造型 aFrom→aTo 依捲動進度變形，生物動作寫在 motion()
   3) 環境粒子：海雪、氣泡、前景散景，依鏡頭位置循環，形成視差層 */
(function(){
"use strict";
/* ---------- 矩陣 ---------- */
const M={
  persp(fov,asp,n,f){const t=1/Math.tan(fov/2),r=1/(n-f);return new Float32Array([t/asp,0,0,0, 0,t,0,0, 0,0,(f+n)*r,-1, 0,0,2*f*n*r,0])},
  look(e,c,u){let z=[e[0]-c[0],e[1]-c[1],e[2]-c[2]];z=nrm(z);let x=nrm(crs(u,z));const y=crs(z,x);
    return{m:new Float32Array([x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, -dot(x,e),-dot(y,e),-dot(z,e),1]),x,y,z}},
  model(p,ry,rz,rx,s){const cy=Math.cos(ry),sy=Math.sin(ry),cz=Math.cos(rz),sz=Math.sin(rz),cx=Math.cos(rx),sx=Math.sin(rx);
    // R = Ry * Rz * Rx
    const a=[[cz,-sz,0],[sz,cz,0],[0,0,1]],b=[[1,0,0],[0,cx,-sx],[0,sx,cx]],c=[[cy,0,sy],[0,1,0],[-sy,0,cy]];
    const ab=mul3(a,b),R=mul3(c,ab);
    return new Float32Array([R[0][0]*s,R[1][0]*s,R[2][0]*s,0, R[0][1]*s,R[1][1]*s,R[2][1]*s,0, R[0][2]*s,R[1][2]*s,R[2][2]*s,0, p[0],p[1],p[2],1])},
  xf(m,v){return[m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12],m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13],m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]]}};
function nrm(v){const l=Math.hypot(v[0],v[1],v[2])||1;return[v[0]/l,v[1]/l,v[2]/l]}
function crs(a,b){return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
function mul3(a,b){const o=[[0,0,0],[0,0,0],[0,0,0]];for(let i=0;i<3;i++)for(let j=0;j<3;j++)for(let k=0;k<3;k++)o[i][j]+=a[i][k]*b[k][j];return o}

/* ---------- 著色器 ---------- */
const BG_VS=`attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const BG_FS=`precision highp float;
uniform vec2 uRes;uniform vec3 uCam,uR,uU,uF,uIris;uniform float uTan,uAsp,uTime,uAlpha,uLite;
const vec3 SUN=vec3(0.34,0.62,-0.70);
const vec3 SKY_T=vec3(.80,.89,.88),SKY_H=vec3(.975,.958,.915);
float hW(vec2 p,float t,float l){return .05*sin(dot(p,vec2(.8,.15))+t*1.2)*exp(-l*.8)+.04*sin(dot(p,vec2(-.35,1.15))-t*1.05+1.)*exp(-l*1.2)+.022*sin(dot(p,vec2(1.6,1.5))+t*1.9)*exp(-l*2.2)
  +.012*sin(dot(p,vec2(3.1,-2.4))-t*2.5)*exp(-l*3.9)+.006*sin(dot(p,vec2(7.3,5.1))+t*3.3)*exp(-l*8.);}
vec3 nW(vec2 p,float t,float l){float e=.04,h=hW(p,t,l);return normalize(vec3(-(hW(p+vec2(e,0.),t,l)-h)/e,1.,-(hW(p+vec2(0.,e),t,l)-h)/e));}
vec3 sky(vec3 d){float y=max(d.y,0.);vec3 c=mix(SKY_H,SKY_T,pow(y,.55));float s=max(dot(d,normalize(SUN)),0.);c+=vec3(1.,.95,.84)*(pow(s,64.)*.55+pow(s,5.)*.10);return c;}
vec3 above(vec3 ro,vec3 d){if(d.y>-.0008)return sky(d);float t=-ro.y/d.y;vec3 p=ro+d*t;float lod=t*t*.0016/max(-d.y,.02)*.06;vec3 n=nW(p.xz,uTime,lod);n=normalize(mix(n,vec3(0.,1.,0.),clamp(t/90.,0.,.9)));
  float fr=.02+.98*pow(1.-max(dot(-d,n),0.),5.);vec3 rf=sky(reflect(d,n));vec3 deep=vec3(.10,.33,.31),shal=vec3(.46,.74,.69);
  vec3 body=mix(shal,deep,clamp(t/36.,0.,1.));float sss=pow(max(dot(n,normalize(vec3(-SUN.x,.3,-SUN.z))),0.),3.)*.12;
  float sp=pow(max(dot(reflect(d,n),normalize(SUN)),0.),220.)*1.6;vec3 c=mix(body+sss,rf,fr)+sp*vec3(1.,.95,.84);
  return mix(c,SKY_H,clamp(t/200.,0.,1.)*.85);}
vec3 fogC(float dp,float dy){float k=clamp(dp/48.,0.,1.);vec3 c0=vec3(.66,.86,.82),c1=vec3(.19,.49,.46),c2=vec3(.03,.14,.125),c3=vec3(.008,.045,.04);
  vec3 c=k<.3?mix(c0,c1,k/.3):k<.65?mix(c1,c2,(k-.3)/.35):mix(c2,c3,(k-.65)/.35);return c*(.58+.62*smoothstep(-.8,.95,dy));}
/* god rays: march the view ray; each sample looks up where its sunlight entered the wavy surface (refracted sun is steeper),
   so shafts are fixed in the world, run parallel to the light and parallax when the camera moves. */
const vec3 LDN=vec3(-.19,-1.,.39);
float shaftN(vec2 q,float t){float a=sin(q.x*.42+sin(q.y*.31+t*.21)*1.7+t*.17)*sin(q.y*.37-t*.15+sin(q.x*.29-t*.11)*1.4);return pow(max(a,0.),3.)+.35*pow(max(sin(q.x*1.1-q.y*.7+t*.3),0.),6.);}
float shafts(vec3 ro,vec3 d){float acc=0.;float n=uLite>.5?4.:9.;float L=4.2*9./n;float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5);
  for(int i=0;i<9;i++){if(float(i)>=n)break;float s=(float(i)+j)*L;vec3 p=ro+d*s;if(p.y>-.05)break;vec2 e=p.xz-LDN.xz*(p.y/LDN.y);
    acc+=shaftN(e*.55,uTime)*exp(p.y*.065)*exp(-s*.028);}
  return acc*L*.075;}
vec3 below(vec3 ro,vec3 d){float dp=-ro.y;vec3 c=fogC(dp,d.y);
  if(d.y>0.){float t=-ro.y/d.y;vec3 p=ro+d*t;vec2 q=p.xz*.32;
    float ca=abs(sin(q.x*3.+uTime*.7+sin(q.y*2.1+uTime*.5))*sin(q.y*2.7-uTime*.6+sin(q.x*1.7+uTime*.3)));ca=pow(ca,.6);
    float wob=.018*sin(p.x*1.3+uTime*1.1)+.012*sin(p.z*1.9-uTime*1.4);float win=smoothstep(.635,.675,d.y+wob);
    vec3 tir=fogC(dp+10.,-d.y)*.95+ca*.05;vec3 surf=mix(tir,vec3(.97,.985,.955),win)+ca*.14*win;
    float vis=exp(-t*.03)*exp(-dp*.05);c=mix(c,surf,vis*smoothstep(0.,.1,d.y));
    c+=vec3(1.,.98,.92)*smoothstep(.645,.67,d.y+wob)*smoothstep(.70,.67,d.y+wob)*.3*vis;}
  c+=vec3(.86,.97,.92)*shafts(ro,d)*(1.-uLite*.35);
  return c;}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 uv=gl_FragCoord.xy/uRes*2.-1.;vec3 d=normalize(uF+uR*uv.x*uTan*uAsp+uU*uv.y*uTan);float cy=uCam.y;vec3 col;
  if(abs(cy)<.7){float Ly=-cy/.7*1.12+.035*sin(uv.x*7.+uTime*1.6)+.014*sin(uv.x*23.-uTime*2.7);
    vec3 A=above(vec3(uCam.x,max(cy,.06),uCam.z),d),B=below(vec3(uCam.x,min(cy,-.06),uCam.z),d);float m=smoothstep(-.01,.01,uv.y-Ly);
    col=mix(B,A,m)+vec3(1.)*smoothstep(.025,0.,abs(uv.y-Ly))*.22;}
  else col=cy>0.?above(uCam,d):below(uCam,d);
  col*=1.-.20*dot(uv*.72,uv*.72);col+=(hash(gl_FragCoord.xy+uTime)-.5)/255.;
  float a=uAlpha;if(uIris.z>0.){float dd=length(gl_FragCoord.xy-uIris.xy);float rim=smoothstep(uIris.z-70.,uIris.z,dd);a*=rim;col+=vec3(.9,1.,.96)*smoothstep(uIris.z-90.,uIris.z-20.,dd)*(1.-smoothstep(uIris.z-20.,uIris.z+30.,dd))*.35;}
  gl_FragColor=vec4(col*a,a);}`;

/* 粒子著色器。游動參數依 GPT 整理的生物力學文獻值（座頭鯨 0.24 Hz、海月水母 1.282 秒週期、鸚鵡螺剛體噴射 1.51 Hz…），
   未有文獻者（海豚、鯨鯊）為估計值；16 鯊魚的身體動作來自真實 3D 模型的骨架動畫（anim.js），這裡只負責整隻游動路線。kind：1 座頭鯨 2 水母 5 魚群 6 沉積層 7 資料雲 9 拖網 10 筆電 11 鸚鵡螺 12 海雪 13 鯨鯊 14 北極熊（已不用）15 海豚 16 鯊魚 17 座頭鯨（影片動作）18 海豚（影片動作，從下方仰看往上游）。
   swim()：動物真的在畫面中游動：沿一條橫向環路前進，到盡頭側傾、轉身再游回來（uSwimA＝橫向游動範圍）；app.js 的 swimJS() 與它相同。著色器內只寫 ASCII 註解。 */
const PT_VS=`precision highp float;
attribute vec4 aFrom,aTo,aRnd;
uniform mat4 uProj,uView,uMF,uMT;uniform float uKF,uKT,uMorph,uTime,uScale,uFocus,uDof,uSize,uAlpha,uTurb,uSpot,uCamY,uFogK,uOcc;
uniform vec3 uMouse,uColA,uColB,uColC,uFog;uniform float uMouseOn,uShade,uSwimA,uSwimLoop,uSwimV,uSwimPitch,uBake;
varying vec4 vCol;varying float vSoft,vBub;
vec2 rot(vec2 v,float a){float c=cos(a),s=sin(a);return vec2(c*v.x-s*v.y,s*v.x+c*v.y);}
float K(float k,float v){return 1.-step(.5,abs(k-v));}
/* body wave along x (head +x, tail -x). L body length, f Hz, lam wavelength in BL, at tail amplitude in BL. Returns displacement in world units. */
float bw(float x,float L,float f,float lam,float at,float t){float s=clamp((L*.5-x)/L,0.,1.);return L*(.002+at*pow(s,2.6))*sin(6.2832*(f*t-s/lam));}
vec3 motion(vec3 p,float k,float g,float t){
  if(k<.5)return p;
  if(K(k,16.)+K(k,17.)+K(k,18.)>0.)return p;   /* body motion baked from a real animation (anim.js) */
  if(K(k,1.)>0.){/* humpback: dorsoventral, 0.24 Hz, tail 0.12 BL, lambda 1.4 BL; fluke pitch 20 deg, -75 deg phase */
    float L=12.,f=.24,s=clamp((L*.5-p.x)/L,0.,1.);float ph=6.2832*(f*t-s/1.4);p.y+=L*(.002+.12*pow(s,2.6))*sin(ph);
    float x0=-4.4;if(p.x<x0){float th=.349*sin(ph-1.309);p.y+=(p.x-x0)*tan(th)*.8;}p.y+=sin(t*.35)*.12;return p;}
  if(K(k,15.)>0.){/* dolphin: dorsoventral, ~1.0 Hz (estimate), tail 0.14 BL */
    float L=9.,f=1.,s=clamp((L*.5-p.x)/L,0.,1.);float ph=6.2832*(f*t-s/1.2);p.y+=L*(.002+.14*pow(s,2.6))*sin(ph);
    float x0=-3.2;if(p.x<x0){p.y+=(p.x-x0)*tan(.35*sin(ph-1.309))*.8;}return p;}
  if(K(k,13.)>0.){if(uBake>.5)return p;/* uBake: body motion baked from video (anim.js) */ /* whale shark: lateral (horizontal) wave, ~0.35 Hz (estimate), tail 0.10 BL, lambda 1.0 BL */
    float L=12.,f=.35,s=clamp((L*.5-p.x)/L,0.,1.);float ph=6.2832*(f*t-s);p.z+=L*(.003+.10*pow(s,2.6))*sin(ph);
    if(p.x<-4.6){p.z+=(p.x+4.6)*tan(.42*sin(ph-1.22))*.7;}return p;}
  if(K(k,14.)>0.){/* polar bear: forelimb paddling, hind limbs trail */
    float a=.45*sin(t*2.4);if(p.x>.3&&p.y<-.2){float w=smoothstep(-.2,-1.8,p.y);vec2 q=p.xy-vec2(2.,.2);float c=cos(a*w),sn=sin(a*w);p.xy=vec2(2.,.2)+vec2(c*q.x-sn*q.y,sn*q.x+c*q.y);}
    if(p.x<-2.4)p.y+=sin(t*1.2+1.)*.12*(-p.x-2.4);p.y+=sin(t*1.2)*.08;return p;}
  if(K(k,2.)>0.){/* moon jelly, cycle 1.282 s: smooth fast contraction (20%), slower relaxation (30%), glide (50%).
      The margin curls inward and down (apex barely moves); the body surges with a continuous per-cycle advance (no snap);
      tentacles and oral arms lag by about 0.18 cycle and trail behind the surge. Water flows past, so the jelly rises. */
    float T=1.282,u=fract(t/T),ut=fract(t/T-.18);
    float c=u<.2?.5-.5*cos(3.14159*u/.2):u<.5?.5+.5*cos(3.14159*(u-.2)/.3):0.;
    float ct=ut<.2?.5-.5*cos(3.14159*ut/.2):ut<.5?.5+.5*cos(3.14159*(ut-.2)/.3):0.;
    float g1=smoothstep(0.,.6,u),g2=smoothstep(0.,.6,ut);
    if(p.y>-.15){float rn=clamp(length(vec2(p.x,p.z))/2.4,0.,1.2);float m=pow(smoothstep(.3,1.05,rn),1.4)*(1.-smoothstep(.4,2.6,p.y));
      p.xz*=1.-.24*c*m;p.y-=.42*c*m*rn;p.y+=.1*c*(1.-m);}
    else{float l=-p.y,w=smoothstep(0.,5.,l);p.xz*=1.-.10*ct*w;p.y-=.35*(g2-ut)*w;p.x+=sin(l*.42-t*.9)*.05*l;p.z+=cos(l*.37-t*.8)*.04*l;}
    p.y+=.55*(g1-u);return p;}
  if(K(k,11.)>0.){/* nautilus: rigid shell, pulsed jet 1.51 Hz: small surge and 2.5 deg pitch, never spins */
    float ph=6.2832*1.51*t;p.x+=.07*sin(ph);float a=.044*sin(ph+1.);p.xy=vec2(p.x*cos(a)-p.y*sin(a),p.x*sin(a)+p.y*cos(a));p.y+=sin(t*.4)*.12;return p;}
  if(K(k,5.)>0.){float sp=.08+.05*fract(g*13.71);p.xz=rot(p.xz,-t*sp);p.y+=sin(t*.8+g*61.)*.32;return p;}
  if(K(k,6.)>0.){p.xz=rot(p.xz,t*(.05+.012*p.y));return p;}
  if(K(k,7.)>0.){p+=.45*vec3(sin(t*.3+g*20.+p.y),cos(t*.27+g*31.+p.z*.3),sin(t*.21+g*11.+p.x*.2));p.xz=rot(p.xz,t*.02);return p;}
  if(K(k,9.)>0.){float r=1.+.05*sin(t*.9+p.x*.5);p.yz*=r;p.y+=sin(t*.6+p.x*.3)*.15;return p;}
  if(K(k,10.)>0.){p.y+=sin(t*.6)*.06;return p;}
  p+=.6*vec3(sin(t*.2+g*40.),sin(t*.15+g*17.),cos(t*.18+g*23.));return p;}
vec3 swim(vec3 p,float t){if(uSwimA<=0.)return p;float A=uSwimA;
  if(uSwimLoop<.5){/* wander in place: gentle yaw, bank leading the turn, small drift (used when the animal must stay put) */
    float yw=.28*sin(t*.11),bk=-.3*cos(t*.11),pt=.05*sin(t*.07+1.);
    p.yz=vec2(p.y*cos(bk)-p.z*sin(bk),p.y*sin(bk)+p.z*cos(bk));p.xy=vec2(p.x*cos(pt)-p.y*sin(pt),p.x*sin(pt)+p.y*cos(pt));
    p.xz=vec2(p.x*cos(yw)+p.z*sin(yw),-p.x*sin(yw)+p.z*cos(yw));return p+vec3(sin(t*.09),sin(t*.13)*.3,sin(t*.11)*.6)*A*.4;}
  float a=t*uSwimV/max(A,1.);
  vec3 c=vec3(sin(a)*A,sin(2.*a)*.06*A,(cos(a)-1.)*.35*A),d=vec3(cos(a)*A,cos(2.*a)*.12*A,-sin(a)*.35*A);
  float yaw=atan(-d.z,d.x),pit=atan(d.y,length(d.xz))+uSwimPitch,bank=.45*sin(a)*sin(a);
  p.yz=vec2(p.y*cos(bank)-p.z*sin(bank),p.y*sin(bank)+p.z*cos(bank));
  p.xy=vec2(p.x*cos(pit)-p.y*sin(pit),p.x*sin(pit)+p.y*cos(pit));p.xz=vec2(p.x*cos(yaw)+p.z*sin(yaw),-p.x*sin(yaw)+p.z*cos(yaw));
  return p+c;}
vec3 tint(float k,float g){if(K(k,5.)>0.){float h=fract(g*7.37);return mix(uColA,uColB,.25+.5*h);}return mix(uColA,uColB,smoothstep(.25,1.,g));}
vec3 curl(vec3 p){return vec3(sin(p.y*1.3+uTime*.3)+sin(p.z*.9),sin(p.z*1.1-uTime*.25)+sin(p.x*.8),sin(p.x*1.2+uTime*.2)+sin(p.y*.7));}
void main(){float t=uTime;
  vec3 lf=motion(aFrom.xyz,uKF,aFrom.w,t),lt=motion(aTo.xyz,uKT,aTo.w,t);
  float swF=K(uKF,1.)+K(uKF,13.)+K(uKF,14.)+K(uKF,15.)+K(uKF,16.)+K(uKF,17.)+K(uKF,18.),swT=K(uKT,1.)+K(uKT,13.)+K(uKT,14.)+K(uKT,15.)+K(uKT,16.)+K(uKT,17.)+K(uKT,18.);
  vec3 sf=swF>0.?swim(lf,t):lf,st=swT>0.?swim(lt,t):lt;
  vec3 wf=(uMF*vec4(sf,1.)).xyz,wt=(uMT*vec4(st,1.)).xyz;
  float bub=0.;if(K(uKF,1.)+K(uKF,17.)>0.&&uCamY<0.&&aFrom.x>3.&&aFrom.y>.2&&aRnd.y>.992){float per=4.2;float u=fract(t/per+floor(aRnd.w*3.)/3.+aRnd.x*.05);float tb=t-u*per;
    wf=(uMF*vec4(swim(motion(aFrom.xyz,uKF,aFrom.w,tb),tb),1.)).xyz+vec3(sin(u*9.+aRnd.w*30.)*.25*u,u*u*4.5+u*.6,cos(u*7.+aRnd.x*20.)*.2*u);bub=u;}
  float d0=aRnd.x*.42;float m=smoothstep(d0,d0+.58,uMorph);vec3 p=mix(wf,wt,m);float env=sin(3.14159*m);
  p+=env*(curl(p*.13+aRnd.w*3.)*1.6+vec3(1.4,.6,-.5))*uTurb;
  vec3 dm=p-uMouse;float dd=dot(dm,dm);p+=normalize(dm+1e-4)*uMouseOn*1.35*exp(-dd*.16);
  float g=mix(aFrom.w,aTo.w,m);float k=m<.5?uKF:uKT;
  vec3 col=mix(tint(uKF,aFrom.w),tint(uKT,aTo.w),m);
  float L=0.;
  float sh=mix(.55+.55*clamp(lf.y*.32+.5,0.,1.),.55+.55*clamp(lt.y*.32+.5,0.,1.),m);col*=mix(1.,sh,uShade);
  float hi=step(.97,g)*(1.-step(4.5,k)*step(k,5.5));col=mix(col,(K(k,1.)+K(k,13.)>0.)?uColC*.72:uColB*1.25+vec3(.1),hi*.9);
  vec4 mv=uView*vec4(p,1.);gl_Position=uProj*mv;float dz=max(-mv.z,.1);
  float blur=clamp(abs(dz-uFocus)/uFocus,0.,1.6)*uDof;
  float sz=uSize*(.55+.9*aRnd.y)*(1.+hi*((K(k,1.)+K(k,13.)>0.)?.25:1.4));gl_PointSize=clamp(sz*uScale/dz*(1.+blur*2.6),1.,64.);
  float a=uAlpha*(.45+.55*aRnd.z)/(1.+blur*blur*5.);a*=.82+.18*sin(t*2.1+aRnd.w*40.);a*=1.-uSpot*.78*(1.-hi);
  if(uCamY>0.&&p.y<0.){a*=.30*exp(p.y*.07);col=mix(col,vec3(.08,.32,.3),.55);}
  if(uCamY<0.&&p.y>.3)a*=.12;
  float an=K(k,1.)+K(k,13.)+K(k,14.)+K(k,15.)+K(k,16.)+K(k,17.)+K(k,18.);
  if(uCamY<0.&&hi<.5){float dep=max(-p.y,0.);
    vec2 cq=p.xz*.45;float ca=abs(sin(cq.x*2.3+t*.8+sin(cq.y*1.7+t*.6))*sin(cq.y*2.1-t*.7+sin(cq.x*1.3+t*.4)));ca=ca*ca*ca;
    float top=clamp(mix(lf.y,lt.y,m)*.35+.5,0.,1.);col+=col*ca*top*top*exp(-dep*.09)*1.1;col*=mix(1.,mix(.68,1.15,top),an);
    vec3 ab=exp(-vec3(.03,.009,.004)*(dep*.8+dz*.6));col*=ab;col=mix(col,vec3(dot(col,vec3(.3,.5,.2))),.25)*1.05;}
  float fg=1.-exp(-dz*uFogK);a*=1.-fg*.85;col=mix(col,uFog,fg*uOcc);
  if(bub>0.){float bw2=(1.-m);col=mix(col,vec3(.82,.95,1.)*.9,bw2);a*=mix(1.,smoothstep(0.,.08,bub)*(1.-bub)*1.3,bw2);gl_PointSize=min(gl_PointSize*mix(1.,2.2+bub*2.6,bw2),64.);}
  vCol=vec4(col,a);vSoft=max(blur,.45*an*step(uCamY,0.));vBub=bub>0.?1.-m:0.;}`;
const PT_FS=`precision highp float;varying vec4 vCol;varying float vSoft,vBub;uniform float uOcc;
void main(){vec2 c=gl_PointCoord-.5;float r=length(c)*2.;if(r>1.)discard;float a=smoothstep(1.,.15,r);a*=a;a+=.55*smoothstep(.38,0.,r)*(1.-min(vSoft,1.));
  if(vBub>0.){float ring=smoothstep(.55,.82,r)*smoothstep(1.,.86,r)+.9*smoothstep(.22,.05,length(c-vec2(-.14,.14))*2.)+.12;a=mix(a,ring,vBub);}
  a*=vCol.a;gl_FragColor=vec4(vCol.rgb*a,a*uOcc);}`;

const AM_VS=`precision highp float;attribute vec4 aP;uniform mat4 uProj,uView;uniform vec3 uCam,uFlow;uniform float uTime,uScale,uAlpha,uFocus;
varying float vA;varying float vK;
void main(){float k=aP.w;vec3 box=k<1.?vec3(34.,22.,34.):k<2.?vec3(20.,16.,20.):vec3(9.,7.,9.);
  vec3 off=k<1.?vec3(sin(uTime*.05+aP.x*9.)*.6,-uTime*.12,cos(uTime*.04+aP.z*7.)*.6):k<2.?vec3(sin(uTime*.9+aP.x*30.)*.25,uTime*(1.1+aP.y*1.4),0.):vec3(uTime*.18,sin(uTime*.2)*.3,0.);
  vec3 p=uCam+(fract(aP.xyz-(uCam+off+uFlow)/box)-.5)*box;vec4 mv=uView*vec4(p,1.);gl_Position=uProj*mv;float dz=max(-mv.z,.1);
  float s=k<1.?.06:k<2.?.06:.55;float blur=clamp(abs(dz-uFocus)/uFocus,0.,2.);gl_PointSize=clamp(s*uScale/dz*(1.+blur*2.),1.,k>2.?220.:28.);
  float a=uAlpha*(k<1.?.5:k<2.?.45:.12)/(1.+blur*blur*(k>2.?.3:3.));a*=smoothstep(.2,-.4,p.y);if(-mv.z<.4)a=0.;vA=a;vK=k;}`;
const AM_FS=`precision highp float;varying float vA;varying float vK;uniform vec3 uTint;
void main(){vec2 c=gl_PointCoord-.5;float r=length(c)*2.;if(r>1.)discard;float a;
  if(vK>=1.&&vK<2.){a=smoothstep(1.,.75,r)*(.35+.65*smoothstep(.55,.95,r))+smoothstep(.35,0.,length(c-vec2(-.15,.15))*2.)*.8;}else a=smoothstep(1.,0.,r);
  a*=vA;gl_FragColor=vec4(uTint*a,a*.35);}`;

function sh(gl,type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s}
function prog(gl,vs,fs){const p=gl.createProgram();gl.attachShader(p,sh(gl,gl.VERTEX_SHADER,vs));gl.attachShader(p,sh(gl,gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));const u={},a={};
  for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const n=gl.getActiveUniform(p,i).name;u[n]=gl.getUniformLocation(p,n)}
  for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_ATTRIBUTES);i++){const n=gl.getActiveAttrib(p,i).name;a[n]=gl.getAttribLocation(p,n)}return{p,u,a}}

function SeaGL(canvas,N,AMB){
  const gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
  if(!gl)throw new Error('no webgl');
  const bg=prog(gl,BG_VS,BG_FS),pt=prog(gl,PT_VS,PT_FS),am=prog(gl,AM_VS,AM_FS);
  const tri=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,tri);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const bFrom=gl.createBuffer(),bTo=gl.createBuffer(),bRnd=gl.createBuffer(),bAm=gl.createBuffer();
  const rnd=new Float32Array(N*4);let s=7;const R=()=>(s=(s*16807)%2147483647)/2147483647;for(let i=0;i<N*4;i++)rnd[i]=R();
  gl.bindBuffer(gl.ARRAY_BUFFER,bRnd);gl.bufferData(gl.ARRAY_BUFFER,rnd,gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER,bFrom);gl.bufferData(gl.ARRAY_BUFFER,N*16,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,bTo);gl.bufferData(gl.ARRAY_BUFFER,N*16,gl.DYNAMIC_DRAW);
  const am_=new Float32Array(AMB*4);const nk=[Math.floor(AMB*.9),Math.floor(AMB*.05)];for(let i=0;i<AMB;i++){am_[i*4]=R();am_[i*4+1]=R();am_[i*4+2]=R();am_[i*4+3]=i<nk[0]?.5:i<nk[0]+nk[1]?1.5:2.5}
  gl.bindBuffer(gl.ARRAY_BUFFER,bAm);gl.bufferData(gl.ARRAY_BUFFER,am_,gl.STATIC_DRAW);
  let curF=null,curT=null;
  function load(buf,arr){gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferSubData(gl.ARRAY_BUFFER,0,arr)}
  function attr(P,name,buf){const l=P.a[name];if(l===undefined||l<0)return;gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,4,gl.FLOAT,false,0,0)}
  function clearAttrs(){for(let i=0;i<4;i++)gl.disableVertexAttribArray(i)}
  return{gl,M,
    setShapes(a,b){if(a!==curF){load(bFrom,a);curF=a}if(b!==curT){load(bTo,b);curT=b}},
    refresh(a){if(a===curF)load(bFrom,a);if(a===curT)load(bTo,a)},   /* 骨架動畫粒子（anim.js）每幀改了內容時重新上傳 */
    render(S){const w=canvas.width,h=canvas.height;gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
      const cam=S.cam,L=M.look(cam.pos,cam.look,[0,1,0]),P=M.persp(cam.fov*Math.PI/180,w/h,.1,400),tan=Math.tan(cam.fov*Math.PI/360);
      clearAttrs();
      if(S.bgAlpha>0){gl.disable(gl.BLEND);gl.useProgram(bg.p);gl.bindBuffer(gl.ARRAY_BUFFER,tri);gl.enableVertexAttribArray(bg.a.p);gl.vertexAttribPointer(bg.a.p,2,gl.FLOAT,false,0,0);
        const U=bg.u;gl.uniform2f(U.uRes,w,h);gl.uniform3fv(U.uCam,cam.pos);gl.uniform3fv(U.uR,L.x);gl.uniform3fv(U.uU,L.y);gl.uniform3fv(U.uF,[-L.z[0],-L.z[1],-L.z[2]]);
        gl.uniform1f(U.uTan,tan);gl.uniform1f(U.uAsp,w/h);gl.uniform1f(U.uTime,S.time);gl.uniform1f(U.uAlpha,S.bgAlpha);gl.uniform1f(U.uLite,S.lite?1:0);gl.uniform3fv(U.uIris,S.iris);
        gl.drawArrays(gl.TRIANGLES,0,3);gl.disableVertexAttribArray(bg.a.p)}
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      const scale=h/(2*tan);
      if(S.ambAlpha>0&&cam.pos[1]<.5){gl.useProgram(am.p);attr(am,'aP',bAm);const U=am.u;gl.uniformMatrix4fv(U.uProj,false,P);gl.uniformMatrix4fv(U.uView,false,L.m);
        gl.uniform3fv(U.uCam,cam.pos);gl.uniform1f(U.uTime,S.time);gl.uniform1f(U.uScale,scale);gl.uniform1f(U.uAlpha,S.ambAlpha);gl.uniform1f(U.uFocus,S.focus);gl.uniform3fv(U.uTint,S.ambTint);gl.uniform3fv(U.uFlow,S.flowOff||[0,0,0]);
        gl.drawArrays(gl.POINTS,0,AMB);clearAttrs()}
      if(S.ptAlpha>0){gl.useProgram(pt.p);attr(pt,'aFrom',bFrom);attr(pt,'aTo',bTo);attr(pt,'aRnd',bRnd);const U=pt.u;
        gl.uniformMatrix4fv(U.uProj,false,P);gl.uniformMatrix4fv(U.uView,false,L.m);gl.uniformMatrix4fv(U.uMF,false,S.mF);gl.uniformMatrix4fv(U.uMT,false,S.mT);
        gl.uniform1f(U.uKF,S.kF);gl.uniform1f(U.uKT,S.kT);gl.uniform1f(U.uMorph,S.morph);gl.uniform1f(U.uTime,S.time);gl.uniform1f(U.uScale,scale);
        gl.uniform1f(U.uFocus,S.focus);gl.uniform1f(U.uDof,S.dof);gl.uniform1f(U.uSize,S.size);gl.uniform1f(U.uAlpha,S.ptAlpha);gl.uniform1f(U.uTurb,S.turb);
        gl.uniform1f(U.uSwimA,S.swimA);gl.uniform1f(U.uSwimLoop,S.swimLoop);gl.uniform1f(U.uSwimV,S.swimV||.9);gl.uniform1f(U.uSwimPitch,S.swimPitch||0);if(U.uBake)gl.uniform1f(U.uBake,S.bake||0);gl.uniform1f(U.uSpot,S.spot);gl.uniform1f(U.uCamY,cam.pos[1]);gl.uniform1f(U.uFogK,S.fogK);gl.uniform1f(U.uOcc,S.occ);
        gl.uniform3fv(U.uMouse,S.mouse);gl.uniform1f(U.uMouseOn,S.mouseOn);gl.uniform3fv(U.uColA,S.colA);gl.uniform3fv(U.uColB,S.colB);gl.uniform3fv(U.uColC,S.colC);gl.uniform3fv(U.uFog,S.fog);gl.uniform1f(U.uShade,S.shade);
        gl.drawArrays(gl.POINTS,0,N);clearAttrs()}
      return{view:L.m,proj:P}}}}
window.SeaGL=SeaGL;window.SEA_M=M;
})();
