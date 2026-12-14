/* ======== 粒子造型（程序生成的 3D 點雲）========
   每個造型回傳 Float32Array(N*4)：x, y, z, g。
   物件座標：x 朝前（頭）、y 朝上、z 朝右，生物長度約 10 單位。
   g 的意義依造型而定（色調、部位），shader 會依 kind 解讀（見 gl.js motion()）。
   全部用固定種子亂數，每次開頁形狀相同。不依賴外部模型檔。 */
(function(){
"use strict";
const PI=Math.PI,TAU=PI*2;
function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
const gauss=r=>{let u=0,v=0;while(!u)u=r();v=r();return Math.sqrt(-2*Math.log(u))*Math.cos(TAU*v)};
const cl=(v,a,b)=>v<a?a:v>b?b:v;
const sstep=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t)};

/* 依權重把 N 個點分給各部位；每個部位是一個 (r)=>[x,y,z,g] 取樣函式 */
function build(N,seed,parts){
  const r=rng(seed),out=new Float32Array(N*4);const tot=parts.reduce((s,p)=>s+p[0],0);
  let cnt=parts.map(p=>Math.floor(N*p[0]/tot));let rest=N-cnt.reduce((a,b)=>a+b,0);for(let i=0;rest>0;i=(i+1)%cnt.length,rest--)cnt[i]++;
  let k=0;parts.forEach((p,j)=>{for(let i=0;i<cnt[j];i++){const v=p[1](r,i,cnt[j]);out[k++]=v[0];out[k++]=v[1];out[k++]=v[2];out[k++]=v[3]}});
  shuffle(out,N,r);return out}
/* 打散順序：morph 時相鄰粒子不會整塊一起移動 */
function shuffle(a,N,r){for(let i=N-1;i>0;i--){const j=Math.floor(r()*(i+1));for(let c=0;c<4;c++){const t=a[i*4+c];a[i*4+c]=a[j*4+c];a[j*4+c]=t}}}
/* 依權重函式取樣 u∈[0,1] */
function pickU(r,f,fmax){for(let n=0;n<40;n++){const u=r();if(r()*fmax<=f(u))return u}return r()}

/* ---------- 座頭鯨 ---------- */
function whaleProc(N){
  const L=12,R0=1.6;
  const rad=u=>{const s=Math.pow(cl(u,0,1),.82);return R0*Math.pow(Math.sin(PI*s),.62)*(1-.16*u)+.16*(1-u)+.05};
  const surf=(u,th,k)=>{const x=-L/2+u*L,r=rad(u)*k;let y=Math.sin(th)*r*.86,z=Math.cos(th)*r;if(y<0)y*=.92;if(u>.78&&y>0)y*=1-(u-.78)*1.6;return[x,y-(u>.7?(u-.7)*.5:0),z]};
  return build(N,11,[
    [.60,r=>{const u=pickU(r,rad,1.4),p=surf(u,r()*TAU,1);return[...p,.05+.1*r()]}],
    [.05,r=>{const u=.15+r()*.8,p=surf(u,r()*TAU,.55+.4*r());return[...p,.02]}],               // 體內稀疏（體積感）
    [.11,r=>{const s=Math.pow(r(),.8)*(r()<.5?-1:1),a=Math.abs(s),xl=-5.8-1.15*Math.pow(a,1.5),c=(1.25*Math.pow(1-a*a,.55)+.1),edge=r()<.38;
      let x=edge?(r()<.5?xl:xl-c+.28*Math.exp(-((s/.13)**2))):xl-r()*c;return[x,.18*a*a+(r()-.5)*.07,s*2.7,edge?.62:.3]}],
    [.12,r=>{const side=r()<.5?-1:1,t=Math.pow(r(),.9),ch=.62*(1-t)+.14,w=r()-.5,edge=r()<.4;const bump=.05*Math.sin(t*38);
      const x=2.5-t*2.1+(edge?(w>0?.5:-.5)*ch:w*ch)+bump*(w>0?1:0),y=-.55-t*1.25+(r()-.5)*.05,z=side*(1.0+t*3.6);return[x,y,z,edge?.62:.32]}],
    [.06,r=>{const u=.52+r()*.46,k=Math.round((r()-.5)*13),th=-PI/2+k*.11;const p=surf(u,th,1.015);return[...p,.96]}],  // 腹褶
    [.025,r=>{const u=.31+r()*.08,th=PI/2+(r()-.5)*.35,p=surf(u,th,1);p[1]+=.25*Math.sin((u-.31)/.08*PI)*r();return[...p,.6]}],
    [.035,r=>{const u=.6+r()*.38,p=surf(u,PI/2+(r()-.5)*.5,1.01);return[...p,.45*(r()<.3?1:0)]}],  // 頭頂瘤突
    [.004,r=>{const s=r()<.5?-1:1,u=.87;const p=surf(u,s>0?.05:PI-.05,1.02);return[p[0]+(r()-.5)*.08,p[1]-.12+(r()-.5)*.08,p[2],.96]}]])}

/* ---------- 由圖片產生的形狀（present/assets/shapes.js，tools/present_shapes.py 產生） ----------
   亮度越高粒子越密、輪廓與細紋再加權，厚度由輪廓鼓起（或 Gemini 深度圖）而來；正反兩面＋少量體內點。
   圖中頭朝右 → 物件座標 +x；o.len＝世界長度，o.thick＝厚度倍率，o.origin＝y=0 的位置（"rim" 水母傘緣、數字為由上往下比例）。 */
const IMG=window.IMG_SHAPES||{},IMGC={};
function imgData(name){if(IMGC[name])return IMGC[name];const d=IMG[name];if(!d)return null;
  const dec=b=>{const s=atob(b),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u};
  return IMGC[name]=Object.assign({},d,{L:dec(d.lum),D:dec(d.dep)})}
function imgShape(name,N,o,seed){const d=imgData(name);if(!d)return null;const{w,h,L,D}=d,r=rng(seed||7);
  const n=w*h,cdf=new Float64Array(n);let acc=0;
  for(let i=0;i<n;i++){const l=L[i]/255;let wt=0;if(l>0){const x=i%w,y=(i/w)|0;
      const nb=(x>0?L[i-1]:0)+(x<w-1?L[i+1]:0)+(y>0?L[i-w]:0)+(y<h-1?L[i+w]:0);
      const edge=(x>0&&!L[i-1])||(x<w-1&&!L[i+1])||(y>0&&!L[i-w])||(y<h-1&&!L[i+w]);
      wt=.12+Math.pow(l,1.6)+Math.min(1.2,Math.abs(4*L[i]-nb)/255*2.2)+(edge?(o.edge??.9):0)}
    acc+=wt;cdf[i]=acc}
  const sc=o.len/w,oy=o.origin==="rim"?d.rim:(o.origin??.5),zk=d.dmax*sc*(o.thick??1),out=new Float32Array(N*4);
  for(let k=0;k<N;k++){const t=r()*acc;let lo=0,hi=n-1;while(lo<hi){const m=(lo+hi)>>1;if(cdf[m]<t)lo=m+1;else hi=m}
    const i=lo,x=(i%w+r())/w,y=(((i/w)|0)+r())/h,dep=D[i]/255,inner=r()<.12;
    const z=(r()<.5?-1:1)*dep*(inner?r():1)*zk;const l=L[i]/255;
    out.set([(x-.5)*o.len,(oy-y)*h*sc,z,Math.min(.93,.06+.9*Math.pow(l,1.15))],k*4)}
  return out}
const IMGOPT={whale:{len:12,thick:.9},dolphin:{len:9,thick:.9},whaleshark:{len:12,thick:.85},jelly:{len:6.8,thick:.55,origin:"rim",edge:.6},laptop:{len:6.6,thick:.12,edge:1.2}};
function fromImg(name,N,fallback,seed){const s=imgShape(name,N,IMGOPT[name],seed);return s||fallback(N)}

/* ---------- 鯨鯊與前方的高通專利號（第八幕）：鯨鯊追著由金色粒子組成的專利號游動 ----------
   專利號取自 acts.js 的 PRESENT_DEMO.pn；ORB＝專利號中心（標籤、虹膜孔都對準這裡）。 */
const SH=imgData("whaleshark"),TXW=6.2,ORB=SH?[12/2+.9+TXW/2,(.5-SH.headY)*SH.h*(12/SH.w),0]:[9.9,.35,0];
function textPts(str,n,width,r){const cw=1600,chh=240,c=document.createElement('canvas');c.width=cw;c.height=chh;const g=c.getContext('2d');
  g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';let fs=190;g.font=`600 ${fs}px "IBM Plex Mono",ui-monospace,Menlo,monospace`;
  while(g.measureText(str).width>cw*.96&&fs>40){fs-=10;g.font=`600 ${fs}px "IBM Plex Mono",ui-monospace,Menlo,monospace`}
  g.fillText(str,cw/2,chh/2);const d=g.getImageData(0,0,cw,chh).data,px=[];for(let i=0;i<cw*chh;i+=1)if(d[i*4+3]>110)px.push(i);
  const out=new Float32Array(n*4),h=width*chh/cw;if(!px.length)return out;
  for(let k=0;k<n;k++){const i=px[Math.floor(r()*px.length)],x=(i%cw+r())/cw,y=(((i/cw)|0)+r())/chh;out.set([(x-.5)*width,(.5-y)*h,(r()-.5)*.16,1],k*4)}return out}
function whaleLight(N){const nt=Math.floor(N*.065),nb=N-nt,w=fromImg("whaleshark",nb,whaleProc,151),out=new Float32Array(N*4);out.set(w);const r=rng(144);
  const pn=(window.PRESENT_DEMO&&window.PRESENT_DEMO.pn)||"US9237356B2",t=textPts(pn,nt,TXW,r);
  for(let i=0;i<nt;i++){out[(nb+i)*4]=t[i*4]+ORB[0];out[(nb+i)*4+1]=t[i*4+1]+ORB[1];out[(nb+i)*4+2]=t[i*4+2];out[(nb+i)*4+3]=1}
  shuffle(out,N,r);return out}

/* ---------- 水母（實驗展示用的大型透明水母） ---------- */
function jellyProc(N){
  const R=2.6;
  const bell=(rho,ph,k)=>{let r=R*rho*(1+.055*Math.sin(16*ph)*Math.pow(rho,6));let y=1.7*(1-Math.pow(rho,2.1))-.3*Math.pow(rho,9);return[Math.cos(ph)*r*k,y*k-(1-k)*.25,Math.sin(ph)*r*k]};
  return build(N,22,[
    [.34,r=>{const rho=Math.sqrt(r()),ph=r()*TAU;return[...bell(rho,ph,1),.18+.08*r()]}],
    [.10,r=>{const rho=Math.sqrt(r())*.95,ph=r()*TAU;return[...bell(rho,ph,.82),.1]}],
    [.07,r=>{const ph=Math.floor(r()*8)*TAU/8+(r()-.5)*.02,rho=r();return[...bell(rho,ph,1.01),.72]}],
    [.07,r=>{const ph=r()*TAU;const p=bell(1,ph,1);return[p[0],p[1]+(r()-.5)*.06,p[2],.86]}],
    [.17,r=>{const k=Math.floor(r()*4),t=r(),base=k*TAU/4+.4;const y=-.2-t*5.2,sw=.55*Math.sin(t*7+k)*t,fr=.35*Math.sin(t*31+k*2)*(1-t*.5)*(r()-.5)*2;
      return[Math.cos(base)*(.45+t*.4)+sw+fr*.4,y,Math.sin(base)*(.45+t*.4)+fr,.5]}],
    [.25,r=>{const k=Math.floor(r()*28),ph=k*TAU/28,t=Math.pow(r(),.85),len=6+2.5*((k*7)%5)/5;const y=-.25-t*len,c=.18*Math.sin(t*9+k)*t*2;
      return[Math.cos(ph)*R*(1-.12*t)+c,y,Math.sin(ph)*R*(1-.12*t)+.18*Math.cos(t*8+k)*t*2,.36]}]])}

/* ---------- 魚群（環形洄游的群體） ---------- */
function school(N){
  const nf=Math.max(120,Math.floor(N/70)),pp=Math.floor(N/nf),r=rng(55),out=new Float32Array(N*4);let k=0;
  for(let f=0;f<nf;f++){const ang=r()*TAU,R=8+gauss(r)*1.9,y=gauss(r)*1.5,l=.45+r()*.35,g=(f+.5)/nf,cx=Math.cos(ang)*R,cz=Math.sin(ang)*R;
    const hx=-Math.sin(ang),hz=Math.cos(ang);/* 逆時針前進方向 */const sx=Math.cos(ang),sz=Math.sin(ang);
    const cnt=f===nf-1?N-k/4:pp;
    for(let i=0;i<cnt;i++){let lx,ly,lz;if(r()<.82){const u=r()*2-1,th=r()*TAU,rr=Math.pow(1-u*u,.55);lx=u*l*.5;ly=Math.sin(th)*rr*l*.17;lz=Math.cos(th)*rr*l*.1}
      else{const t=r(),w=(r()-.5)*2*t;lx=-l*.5-t*l*.28;ly=w*l*.2;lz=0}
      out[k++]=cx+hx*lx+sx*lz;out[k++]=y+ly;out[k++]=cz+hz*lx+sz*lz;out[k++]=g}}
  shuffle(out,N,r);return out}

/* ---------- 拖網（菱形網目＋浮子線＋網底被困的灰魚） ---------- */
function net(N){
  const rr=x=>{const t=(4-x)/12;return 5*Math.pow(1-t,1.25)*(1-.85*t)+.7*t};
  return build(N,66,[
    [.52,r=>{const x=4-r()*12,fam=r()<.5?1:-1,k=Math.floor(r()*26),ph=k*TAU/26+fam*x*.55,R=rr(x);return[x,Math.sin(ph)*R*.85,Math.cos(ph)*R,.32]}],
    [.10,r=>{const ph=r()*TAU,b=Math.abs(Math.sin(ph*12))>.97;return[4+(r()-.5)*.05,Math.sin(ph)*5*.85,Math.cos(ph)*5,b?1:.75]}],
    [.38,r=>{const x=-5.5-r()*2.4,R=rr(x)*.85*Math.sqrt(r()),th=r()*TAU;return[x+(r()-.5)*.3,Math.sin(th)*R*.85,Math.cos(th)*R,.04]}]])}

/* ---------- 筆電（「你看見的是一項產品」） ---------- */
function laptopProc(N){
  const w=6,d=4.2,t=.22,sh=3.9,tilt=1.92;/* 螢幕開啟角（弧度，約 110°） */
  const scr=(u,v,off)=>{const hx=-d/2,y0=t;const ang=PI-tilt;return[hx-Math.cos(ang)*v*sh+off*Math.sin(ang),y0+Math.sin(ang)*v*sh+off*Math.cos(ang),u]};
  return build(N,77,[
    [.18,r=>{const x=(r()-.5)*d,z=(r()-.5)*w;const key=Math.abs(((x+.3)*3.1)%1)<.18||Math.abs(((z)*3.1)%1)<.18;const inKb=x>-1.3&&x<1.0&&Math.abs(z)<2.6;return[x,t,z,inKb&&key?.5:.2]}],
    [.07,r=>{const x=(r()-.5)*d,z=(r()-.5)*w;return[x,0,z,.12]}],
    [.10,r=>{const e=r()*4,s=r()-.5;const p=e<1?[s*d,t,-w/2]:e<2?[s*d,t,w/2]:e<3?[-d/2,t,s*w]:[d/2,t,s*w];return[p[0],p[1]-r()*t,p[2],.62]}],
    [.07,r=>{const x=-.1+(r()-.5)*1.8,z=(r()-.5)*1.4;return[x+1.35,t+.002,z,Math.abs(x)<.85&&Math.abs(z)<.65?.4:.2]}],
    [.33,r=>{const u=(r()-.5)*(w-.5),v=.06+r()*.88;const p=scr(u,v,.02);return[p[0],p[1],p[2],1]}],
    [.13,r=>{const e=r()*4,s=r();const p=e<1?scr((s-.5)*w,0,0):e<2?scr((s-.5)*w,1,0):e<3?scr(-w/2,s,0):scr(w/2,s,0);return[p[0],p[1],p[2],.62]}],
    [.12,r=>{const p=scr((r()-.5)*w,r(),-.06);return[p[0],p[1],p[2],.15]}]])}

/* ---------- 資料沉積層（HEVC Advance 專利池清洗五階段；環面積依筆數比例，粒子為示意） ---------- */
const STRATA=[43095,20267,17316,13525,13506];
const STRATA_Y=[4.2,2.1,0,-2.1,-4.2],STRATA_R=STRATA.map(c=>4.4*Math.sqrt(c/STRATA[0]));
function strata(N){
  const tot=STRATA.reduce((a,b)=>a+b,0);
  const parts=STRATA.map((c,i)=>[c/tot*.9,r=>{const R=STRATA_R[i],edge=r()<.34;const th=r()*TAU,rr=edge?R*(1+(r()-.5)*.02):R*Math.sqrt(r());
    const ring=!edge&&Math.abs((rr/R*7)%1-.5)<.06;return[Math.cos(th)*rr,STRATA_Y[i]+(r()-.5)*(edge?.04:.12),Math.sin(th)*rr,edge?.92:ring?.5:.28]}]);
  parts.push([.1,r=>{const th=r()*TAU,y=-5.6+r()*11.2,vert=r()<.18;const thq=vert?Math.floor(th/(TAU/12))*(TAU/12):th;return[Math.cos(thq)*4.85,y,Math.sin(thq)*4.85,.55]}]);
  return build(N,88,parts)}

/* ---------- 資料雲（「大量專利資料」） ---------- */
function cloud(N){
  const r0=rng(99),cl=[];for(let i=0;i<46;i++)cl.push([gauss(r0)*7,gauss(r0)*3.6,gauss(r0)*7,.6+r0()*1.8]);
  return build(N,99,[
    [.62,r=>{const c=cl[Math.floor(r()*cl.length)];return[c[0]+gauss(r)*c[3],c[1]+gauss(r)*c[3]*.6,c[2]+gauss(r)*c[3],.2+.3*r()]}],
    [.38,r=>{const th=r()*TAU,ph=Math.acos(2*r()-1),R=13*Math.cbrt(r());return[R*Math.sin(ph)*Math.cos(th),R*Math.cos(ph)*.55,R*Math.sin(ph)*Math.sin(th),.1+.2*r()]}]])}

/* ---------- 鸚鵡螺（金色螺旋 → 土星環儀） ---------- */
function nautilus(N){
  const B=.19,A=.32,T0=-1.2,T1=3.25*PI;
  const R=th=>A*Math.exp(B*th);
  return build(N,122,[
    [.82,r=>{const th=T0+Math.pow(r(),.6)*(T1-T0),Rc=R(th),rho=.46*Rc,ps=r()*TAU;const cx=Math.cos(th)*Rc,cy=Math.sin(th)*Rc;
      const nx=Math.cos(th),ny=Math.sin(th);const stripe=Math.sin(th*5.5+ps*.3)>.55&&Math.sin(ps)>-.2;
      return[cx+nx*rho*Math.cos(ps),cy+ny*rho*Math.cos(ps),rho*Math.sin(ps)*1.05,stripe?.95:.35]}],
    [.12,r=>{const k=Math.floor(r()*22),th=T0+(k/22)*(T1-T0)*.85,Rc=R(th),rho=.46*Rc*Math.sqrt(r()),ps=r()*TAU;return[Math.cos(th)*(Rc+rho*Math.cos(ps)*.2),Math.sin(th)*(Rc+rho*Math.cos(ps)*.2),rho*Math.sin(ps),.7]}],
    [.06,r=>{const ps=r()*TAU,th=T1,Rc=R(th),rho=.46*Rc;return[Math.cos(th)*(Rc+rho*Math.cos(ps)),Math.sin(th)*(Rc+rho*Math.cos(ps)),rho*Math.sin(ps),1]}]])}

/* ---------- 散開的海雪（過場用） ---------- */
function snow(N){return build(N,133,[[1,r=>[gauss(r)*9,gauss(r)*6,gauss(r)*9,.1+.25*r()]]])}

const whale=N=>fromImg("whale",N,whaleProc,11),jelly=N=>fromImg("jelly",N,jellyProc,22),laptop=N=>fromImg("laptop",N,laptopProc,77);
const dolphin=N=>fromImg("dolphin",N,whaleProc,161);
const shark=N=>fromImg("whaleshark",N,whaleProc,181);   /* 靜態備援：anim.js 不在時用；有 anim.js 時換成真實游動動畫 */
window.SHAPES={whale,whaleLight,dolphin,shark,jelly,school,net,laptop,strata,cloud,nautilus,snow};
window.SHAPE_INFO={STRATA,STRATA_Y,STRATA_R,ORB};
})();
