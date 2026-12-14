/* ======== 發表頁主程式 ========
   捲動（或發表模式的按鍵）→ 目標時間 want → 平滑後的時間 T → 一切畫面都只由 T 決定（倒捲可完全還原）。
   原始動畫與檢測工具以同網域 iframe 放在粒子畫布「下方」；只改 iframe 網址的 # 參數（由 demo/js/link.js 解讀），不跨頁呼叫 JavaScript。 */
(function(){
"use strict";
const P=window.PRESENT,{TOOLHASH,ACTS,TOTAL,SHAPE_KEYS,CAM,PAL,PALT,TR,IRIS_C,FRAMES,HASH,TX,METRICS,LABELS,NOTES,CFG}=P;
const Q=new URLSearchParams(location.search);
const $=s=>document.querySelector(s);
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,ss=t=>t*t*(3-2*t),sss=t=>t*t*t*(t*(t*6-15)+10);
const mob=matchMedia('(max-width:760px)').matches||matchMedia('(pointer:coarse)').matches;
const ST={lite:Q.has('lite')||mob,calm:Q.has('calm')||matchMedia('(prefers-reduced-motion: reduce)').matches,present:false,paused:false,black:false,hud:false,interact:false,
  want:0,T:0,time:0,hashOverride:null,lastHash:{},gl:null,glOK:false,mouse:[0,0],mouseAt:-1e9,timer:{on:false,total:0,act:{}},fpsS:[]};
document.documentElement.classList.toggle('calm',ST.calm);

/* ---------- DOM ---------- */
const cv=$('#gl'),fg=$('#fg'),fgx=fg.getContext('2d'),txL=$('#tx'),lbL=$('#lb'),frames=$('#frames');
$('#scroll').style.height=`calc(${TOTAL*100}vh + 100vh)`;

/* ---------- 粒子與 WebGL ---------- */
let N,AMB,shapes={};
function makeGL(){N=+Q.get('n')||(ST.lite?36000:90000);AMB=ST.lite?900:2600;shapes={};
  try{ST.gl=SeaGL(cv,N,AMB);ST.glOK=true;document.body.classList.remove('nogl')}catch(e){console.warn('WebGL 不可用，改用備援背景：',e);ST.glOK=false;document.body.classList.add('nogl')}}
const shape=n=>shapes[n]||(shapes[n]=SHAPES[n](N));
function resize(){const d=Math.min(devicePixelRatio||1,ST.lite?1:1.5);cv.width=Math.round(innerWidth*d);cv.height=Math.round(innerHeight*d);
  fg.width=Math.round(innerWidth*Math.min(devicePixelRatio||1,1.5));fg.height=Math.round(innerHeight*Math.min(devicePixelRatio||1,1.5));layoutText()}

/* ---------- 時間軸插值 ---------- */
function track(trk,T){if(T<=trk[0][0])return trk[0][1];for(let i=0;i<trk.length-1;i++){const a=trk[i],b=trk[i+1];if(T<b[0]){const u=ss(clamp((T-a[0])/(b[0]-a[0]||1)));return mix(a[1],b[1],u)}}return trk[trk.length-1][1]}
const mix=(a,b,u)=>Array.isArray(a)?a.map((v,i)=>lerp(v,b[i],u)):lerp(a,b,u);
const stepTrack=(trk,T)=>{let v=trk[0][1];for(const k of trk)if(T>=k[0])v=k[1];return v};
function lerpX(a,b,u){return{p:mix(a.p,b.p,u),ry:lerp(a.ry,b.ry,u),rz:lerp(a.rz,b.rz,u),rx:lerp(a.rx,b.rx,u),s:lerp(a.s,b.s,u)}}
const modelOf=x=>SEA_M.model(x.p,x.ry,x.rz,x.rx,x.s);
function shapeAt(T){const K=SHAPE_KEYS;let i=0;while(i<K.length-1&&K[i+1].t0<=T)i++;const k=K[i],n=K[Math.min(i+1,K.length-1)];
  if(T<=k.t1||k===n){const u=clamp((T-k.t0)/((k.t1-k.t0)||1));return{f:k,t:n,m:0,xF:lerpX(k.a,k.b,u),xT:n.a}}
  return{f:k,t:n,m:clamp((T-k.t1)/(n.t0-k.t1)),xF:k.b,xT:n.a}}
/* 鏡頭：Catmull-Rom（依時間縮放切線）；第 5 欄 true 的鍵切線為 0（切場） */
const isHard=j=>CAM[j]&&CAM[j][4]===true;
function camAt(T){const K=CAM;if(T<=K[0][0])return{pos:K[0][1],look:K[0][2],fov:K[0][3]};if(T>=K[K.length-1][0]){const k=K[K.length-1];return{pos:k[1],look:k[2],fov:k[3]}}
  let i=0;while(T>=K[i+1][0])i++;const a=K[i],b=K[i+1],dt=b[0]-a[0],u=clamp((T-a[0])/dt);
  const H=(c)=>{const va=a[c],vb=b[c];const out=[];const arr=Array.isArray(va);const A=arr?va:[va],B=arr?vb:[vb];
    for(let d=0;d<A.length;d++){const ta=tg(i,c,d),tb=tg(i+1,c,d),h00=2*u*u*u-3*u*u+1,h10=u*u*u-2*u*u+u,h01=-2*u*u*u+3*u*u,h11=u*u*u-u*u;out.push(h00*A[d]+h10*dt*ta+h01*B[d]+h11*dt*tb)}return arr?out:out[0]};
  return{pos:H(1),look:H(2),fov:H(3)}}
function tg(j,c,d){const K=CAM;if(isHard(j)||j<=0||j>=K.length-1)return 0;const p=K[j-1],n=K[j+1];const vp=Array.isArray(p[c])?p[c][d]:p[c],vn=Array.isArray(n[c])?n[c][d]:n[c];
  if(isHard(j-1)&&isHard(j+1))return 0;return(vn-vp)/(n[0]-p[0])*.85}
function palAt(T){let i=0;while(i<PALT.length-1&&PALT[i+1][0]<=T)i++;const a=PAL[PALT[i][1]],bk=PALT[Math.min(i+1,PALT.length-1)];const b=PAL[bk[1]];
  const u=bk[0]===PALT[i][0]?0:ss(clamp((T-PALT[i][0])/(bk[0]-PALT[i][0])));const o={};for(const k in a)o[k]=mix(a[k],b[k],u);return o}
function fogJS(dp){const k=clamp(dp/48),c0=[.66,.86,.82],c1=[.19,.49,.46],c2=[.03,.14,.125],c3=[.008,.045,.04];const c=k<.3?mix(c0,c1,k/.3):k<.65?mix(c1,c2,(k-.3)/.35):mix(c2,c3,(k-.65)/.35);return c.map(v=>v*.92)}
function actAt(T){let a=0;for(let i=0;i<ACTS.length;i++)if(T>=ACTS[i].start-1e-6)a=i;return a}
const BEATS=[];ACTS.forEach((a,i)=>a.beats.forEach((b,j)=>BEATS.push({T:a.start+b,act:i,j})));

/* 與 gl.js 的 swim() 相同：沿橫向環路游動、轉身（給標籤與虹膜孔定位用） */
function swimJS(p,t,A,loop,V=.9,P=0){if(A<=0)return p.slice();
  if(!loop){const yw=.28*Math.sin(t*.11),bk=-.3*Math.cos(t*.11),pt=.05*Math.sin(t*.07+1);let[x,y,z]=p;
    [y,z]=[y*Math.cos(bk)-z*Math.sin(bk),y*Math.sin(bk)+z*Math.cos(bk)];[x,y]=[x*Math.cos(pt)-y*Math.sin(pt),x*Math.sin(pt)+y*Math.cos(pt)];
    [x,z]=[x*Math.cos(yw)+z*Math.sin(yw),-x*Math.sin(yw)+z*Math.cos(yw)];return[x+Math.sin(t*.09)*A*.4,y+Math.sin(t*.13)*.3*A*.4,z+Math.sin(t*.11)*.6*A*.4]}
  const a=t*V/Math.max(A,1);
  const c=[Math.sin(a)*A,Math.sin(2*a)*.06*A,(Math.cos(a)-1)*.35*A],d=[Math.cos(a)*A,Math.cos(2*a)*.12*A,-Math.sin(a)*.35*A];
  const yaw=Math.atan2(-d[2],d[0]),pit=Math.atan2(d[1],Math.hypot(d[0],d[2]))+P,bank=.45*Math.sin(a)**2;let[x,y,z]=p;
  [y,z]=[y*Math.cos(bank)-z*Math.sin(bank),y*Math.sin(bank)+z*Math.cos(bank)];[x,y]=[x*Math.cos(pit)-y*Math.sin(pit),x*Math.sin(pit)+y*Math.cos(pit)];
  [x,z]=[x*Math.cos(yaw)+z*Math.sin(yaw),-x*Math.sin(yaw)+z*Math.cos(yaw)];return[x+c[0],y+c[1],z+c[2]]}
/* 水往後流：游動中的動物原地巡游，海雪與氣泡以牠的巡航速度往反方向流過鏡頭（世界單位／秒，動畫用，比真實慢） */
ST.bake13=window.ANIM_OK&&window.PRESENT_ANIM&&PRESENT_ANIM.whaleshark?1:0;   /* 鯨鯊身體動作改由影片驅動時，著色器不再加程式擺動 */
const CRUISE={2:.35,13:.9,15:1.3,18:1.3};   /* 原地巡游的動物（鯨鯊、海豚）用水往後流表現前進；鯨與鯊魚真的在畫面中來回游 */let flowOff=[0,0,0];
function flowStep(sh,dt){const k=sh.m<.5?sh.f.k:sh.t.k,v=CRUISE[k]||0;if(!v||ST.paused)return;const x=sh.m<.5?sh.xF:sh.xT;
  const dir=k===2?[0,1,0]:[Math.cos(x.ry)*Math.cos(x.rz),Math.sin(x.rz),-Math.sin(x.ry)*Math.cos(x.rz)];for(let i=0;i<3;i++)flowOff[i]-=dir[i]*v*dt*(ST.calm?.4:1)}
function orbWorld(T){const key=SHAPE_KEYS.find(k=>k.s==="whaleLight");const x=T<=key.t1?lerpX(key.a,key.b,clamp((T-key.t0)/(key.t1-key.t0))):key.b;
  return SEA_M.xf(modelOf(x),swimJS(SHAPE_INFO.ORB,ST.time,track(TR.swimA,T),track(TR.swimLoop,T)>.5,track(TR.swimV,T)))}

/* ---------- 投影 ---------- */
let VIEW=null,PROJ=null;
function project(p){if(!VIEW)return null;const v=VIEW,m=PROJ;const x=v[0]*p[0]+v[4]*p[1]+v[8]*p[2]+v[12],y=v[1]*p[0]+v[5]*p[1]+v[9]*p[2]+v[13],z=v[2]*p[0]+v[6]*p[1]+v[10]*p[2]+v[14];
  const cx=m[0]*x+m[8]*z,cy=m[5]*y+m[9]*z,cw=-z;if(cw<=.1)return null;return[(cx/cw*.5+.5)*innerWidth,(1-(cy/cw*.5+.5))*innerHeight,cw]}
function viewProj(cam){const L=SEA_M.look(cam.pos,cam.look,[0,1,0]);VIEW=L.m;PROJ=SEA_M.persp(cam.fov*Math.PI/180,innerWidth/innerHeight,.1,400)}

/* ---------- 文字層 ---------- */
const TXE=TX.map((d,i)=>{const el=document.createElement('section');el.className='tx '+d.cls+' a-'+d.anim;el.dataset.i=i;
  let html=d.html==="@metrics"?metricsHTML():d.html;
  if(d.anim==="surface")el.innerHTML=`<div class="dry">${html}</div><div class="wet" aria-hidden="true">${html}</div>`;else el.innerHTML=html;
  txL.appendChild(el);return{d,el,dry:el.querySelector('.dry'),wet:el.querySelector('.wet'),nums:[...el.querySelectorAll('[data-n],[data-to]')],rows:[...el.querySelectorAll('.row')],top:0,h:0,on:false}});
function metricsHTML(){return `<p class="kick">第七幕 · 數字背後的證據</p><h2>每個數字，都說清楚它不是什麼。</h2>${CFG.metricsConfirmed?'':'<p class="verify">數據待以完整版報告及原始驗證紀錄核對</p>'}<div class="rows">`+
  METRICS.map(m=>`<div class="row"><b>${m[0]}<i>${m[1]}</i></b><div><span>${m[2]}</span><em>${m[3]}</em></div></div>`).join('')+`</div>`}
function layoutText(){TXE.forEach(o=>{o.top=o.el.offsetTop;o.h=o.el.offsetHeight})}
const LBE=LABELS.map(d=>{const el=document.createElement('div');el.className='lbl '+d.cls;el.innerHTML=d.html;lbL.appendChild(el);return{d,el}});
const fade=(T,f,t,w=.16)=>Math.min(f<=0?1:ss(clamp((T-f)/w)),ss(clamp((t-T)/w)));
function waterlineY(cy){if(cy>=.7)return innerHeight*2;if(cy<=-.7)return-innerHeight;const Ly=-cy/.7*1.12;return(1-(Ly+1)/2)*innerHeight}
function updText(T,cam){const wl=waterlineY(cam.pos[1]);
  for(const o of TXE){const d=o.d,v=fade(T,d.f,d.t);const on=v>.001;if(on!==o.on){o.el.classList.toggle('on',on);o.on=on;if(on)layoutText()}if(!on)continue;
    const u=clamp((T-d.f)/(d.t-d.f));const el=o.el;el.style.opacity=v.toFixed(3);let tf="";
    if(d.anim==="drift")tf=`translate3d(${lerp(-24,24,u)}px,${lerp(10,-10,u)}px,0)`;
    else if(d.anim==="sink")tf=`translate3d(0,${lerp(-20,50,u)}px,0)`;
    else if(d.anim==="slide")tf=`translate3d(${(1-v)*70*(u<.5?1:-1)}px,0,0)`;
    else if(d.anim==="rise")tf=`translate3d(0,${lerp(50,-60,u)}px,0)`;
    else if(d.anim==="count"||d.anim==="fade")tf=`translate3d(0,${(1-v)*16}px,0)`;
    else if(d.anim==="surface")tf=`translate3d(0,${lerp(8,-8,u)}px,0) scale(${lerp(1,1.03,u)})`;
    el.style.transform=tf;
    if(o.dry){const rel=wl-o.top;o.dry.style.clipPath=`inset(0 0 ${Math.max(0,o.h-rel)}px 0)`;o.wet.style.clipPath=`inset(${clamp(rel,0,o.h)}px 0 0 0)`;o.wet.style.display=rel<o.h?'':'none'}
    for(const n of o.nums){const k=clamp((T-d.f)/((d.t-d.f)*.45));if(n.dataset.n){const N=+n.dataset.n,suf=n.querySelector('i');n.firstChild.nodeValue=Math.round(N*sss(k)).toLocaleString('en-US')+(suf?'':'')}
      if(n.dataset.to)n.textContent=Math.round(+n.dataset.to*sss(clamp((T-d.f-.1)/.9))).toLocaleString('en-US')}
    if(o.rows.length){const acts=ACTS[6];o.rows.forEach((r,i)=>{const b=acts.start+acts.beats[i]-.12;const rv=ss(clamp((T-b)/.25));r.style.opacity=rv.toFixed(3);r.style.transform=`translate3d(${(1-rv)*40}px,0,0)`})}}}
function updLabels(T,S){for(const o of LBE){const d=o.d,v=fade(T,d.f,d.t,.2);if(v<=.001||!ST.glOK){o.el.style.opacity=0;continue}
    const key=SHAPE_KEYS.find(k=>k.s===d.key);const x=key.t1>=T?lerpX(key.a,key.b,clamp((T-key.t0)/(key.t1-key.t0))):key.b;
    const p=d.swim?orbWorld(T):d.world?[x.p[0]+d.pt[0]*x.s,x.p[1]+d.pt[1]*x.s,x.p[2]+d.pt[2]*x.s]:SEA_M.xf(modelOf(x),d.pt);const s=project(p);if(!s){o.el.style.opacity=0;continue}
    o.el.style.opacity=v.toFixed(3);o.el.style.transform=`translate3d(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px,0)`}}

/* ---------- iframe（原始動畫／工具） ---------- */
const FR=FRAMES.map(f=>({...f,el:null,shown:false}));
function hashAt(T){let h=stepTrack(HASH,T);if(ST.hashOverride&&ST.hashOverride.base===h)h=ST.hashOverride.h;if(ST.hud)h=h.replace('hud=0','hud=1');return h}
function ensureFrame(f){if(f.el)return;const el=document.createElement('iframe');el.className='frame';el.title=f.id==="ocean"?"原始魚群動畫":"原始 SEP 必要性檢測工具";
  el.setAttribute('allow','fullscreen');const h=f.id==="ocean"?hashAt(ST.T):stepTrack(TOOLHASH,ST.T);el.src=f.src+"#"+h;frames.appendChild(el);f.el=el;ST.lastHash[f.id]=h}
function updFrames(T){let any=null;
  for(const f of FR){if(T>=f.preload||T>=f.from-.4)ensureFrame(f);if(!f.el)continue;const on=T>=f.from&&T<f.to;if(on!==f.shown){f.el.classList.toggle('on',on);f.shown=on}
    if(on)any=f;if(f.id==="tool"){const h=stepTrack(TOOLHASH,T);if(h!==ST.lastHash.tool){f.el.src=f.src+"#"+h;ST.lastHash.tool=h}}
    if(f.id==="ocean"){const h=hashAt(T);if(h!==ST.lastHash.ocean){f.el.src=f.src+"#"+h;ST.lastHash.ocean=h}
      const dm=track(TR.frameDim,T);f.el.style.filter=dm>.01?`brightness(${(1-dm*.62).toFixed(3)}) saturate(${(1-dm*.3).toFixed(3)}) blur(${(dm*5).toFixed(1)}px)`:'';
      f.el.style.transform=`scale(${(1+dm*.06+(1-clamp(track(TR.iris,T)))*.06).toFixed(4)})`}}
  frames.classList.toggle('interact',ST.interact&&!!any);return any}

/* ---------- 前景散景（2D，近景遮擋層） ---------- */
const BOK=Array.from({length:14},(_,i)=>({x:Math.random(),y:Math.random(),r:.03+Math.random()*.08,z:.5+Math.random()*1.5,s:Math.random()*6.28}));
let lastCam=null;
function drawFg(cam,a,dark){const w=fg.width,h=fg.height;fgx.clearRect(0,0,w,h);if(a<=.01||ST.calm||ST.lite)return;
  const dx=lastCam?cam.pos[0]-lastCam[0]:0,dy=lastCam?cam.pos[1]-lastCam[1]:0;lastCam=cam.pos.slice();
  for(const b of BOK){b.x=(b.x-dx*.006*b.z+1)%1;b.y=(b.y+dy*.012*b.z+Math.sin(ST.time*.2+b.s)*.0003+1)%1;const R=b.r*h*b.z*.6,x=b.x*w,y=b.y*h;
    const g=fgx.createRadialGradient(x,y,0,x,y,R);const c=dark?'200,240,230':'255,255,250';g.addColorStop(0,`rgba(${c},${.09*a})`);g.addColorStop(.7,`rgba(${c},${.05*a})`);g.addColorStop(1,`rgba(${c},0)`);
    fgx.fillStyle=g;fgx.beginPath();fgx.arc(x,y,R,0,6.283);fgx.fill()}}

/* ---------- 每幀 ---------- */
let last=performance.now(),uiAct=-1,uiInkDark=null,lastFrame=null;
function frame(now){const dt=Math.min(.05,(now-last)/1000);last=now;if(!ST.paused)ST.time+=dt*(ST.calm?.5:1);
  const k=ST.calm?14:ST.present?2.2:2.8;   /* 捲動跟隨的慣性：數字越小越滑順、越慢跟上 */ST.T+=(ST.want-ST.T)*(1-Math.exp(-dt*k));if(Math.abs(ST.want-ST.T)<1e-4)ST.T=ST.want;const T=ST.T;
  const cam=camAt(T);{const asp=innerWidth/innerHeight;if(asp<1.5)cam.fov=Math.min(100,cam.fov*Math.pow(1.6/asp,.62))}if(!ST.calm&&!ST.paused){const uw=cam.pos[1]<0?1.8:1;cam.pos=cam.pos.map((v,i)=>v+(Math.sin(ST.time*(.21+i*.07)+i*2)*.12+Math.sin(ST.time*(.53+i*.11)+i)*.03)*uw);cam.look=cam.look.map((v,i)=>v+Math.sin(ST.time*(.17+i*.05)+i*3)*.06*uw)}   /* 水下鏡頭像手持防水殼：較大的慢浮動加細微晃動 */
  viewProj(cam);
  const sh=shapeAt(T),pal=palAt(T);flowStep(sh,dt);
  const ptA=track(TR.ptAlpha,T),bgA=track(TR.bgAlpha,T),irisV=track(TR.iris,T);
  const fr=updFrames(T);
  /* 虹膜孔中心 */
  let ic=stepTrack(IRIS_C,T),icx=.5,icy=.5;if(ic==="orb"){const p=project(orbWorld(T));if(p){icx=clamp(p[0]/innerWidth,.05,.95);icy=clamp(p[1]/innerHeight,.05,.95)}}else{icx=ic[0];icy=ic[1]}
  const diag=Math.hypot(cv.width,cv.height);const iris=[icx*cv.width,(1-icy)*cv.height,irisV<=.001?0:irisV*diag*1.05+1];
  const glVisible=ptA>.002||(bgA>.002&&irisV<1);cv.style.visibility=glVisible?'visible':'hidden';
  if(ST.glOK&&glVisible){const g=ST.gl;g.setShapes(shape(sh.f.s),shape(sh.t.s));if(window.ANIM_OK){const a=shape(sh.f.s),b=shape(sh.t.s);if(ANIM.animPose(a,ST.time))g.refresh(a);if(b!==a&&ANIM.animPose(b,ST.time))g.refresh(b)}
    const mouseOn=clamp(1-(now-ST.mouseAt)/1800)*(ST.calm?0:1);let mw=[0,-999,0];if(mouseOn>0){const L=SEA_M.look(cam.pos,cam.look,[0,1,0]),tan=Math.tan(cam.fov*Math.PI/360),asp=innerWidth/innerHeight;
      const nx=ST.mouse[0]/innerWidth*2-1,ny=1-ST.mouse[1]/innerHeight*2;const d=[-L.z[0]+L.x[0]*nx*tan*asp+L.y[0]*ny*tan,-L.z[1]+L.x[1]*nx*tan*asp+L.y[1]*ny*tan,-L.z[2]+L.x[2]*nx*tan*asp+L.y[2]*ny*tan];
      const dist=Math.hypot(cam.look[0]-cam.pos[0],cam.look[1]-cam.pos[1],cam.look[2]-cam.pos[2]);mw=cam.pos.map((v,i)=>v+d[i]*dist)}
    const focus=Math.hypot(cam.look[0]-cam.pos[0],cam.look[1]-cam.pos[1],cam.look[2]-cam.pos[2]);
    g.render({cam,time:ST.time,bgAlpha:bgA,iris,lite:ST.lite,ambAlpha:track(TR.amb,T)*(ST.calm?.5:1),ambTint:cam.pos[1]>-9?[.92,1,.97]:[.75,.95,.9],flowOff,focus,
      ptAlpha:ptA*pal.al,shade:pal.shade,mF:modelOf(sh.xF),mT:modelOf(sh.xT),kF:sh.f.k,kT:sh.t.k,morph:sh.m,dof:track(TR.dof,T)*(ST.lite?.5:1),size:pal.size*(ST.lite?1.6:1)*(mob?1.15:1),
      turb:ST.calm?0:track(TR.turb,T),swimA:track(TR.swimA,T),swimLoop:track(TR.swimLoop,T),swimV:track(TR.swimV,T),swimPitch:track(TR.swimPitch,T),bake:ST.bake13,spot:track(TR.spot,T),fogK:pal.fogK,occ:pal.occ,mouse:mw,mouseOn,colA:pal.a,colB:pal.b,colC:pal.c,fog:fogJS(-cam.pos[1])})}
  if(!ST.glOK){const c=cam.pos[1]>0?[.95,.94,.9]:fogJS(-cam.pos[1]);const rgb=c.map(v=>Math.round(v*255)).join(',');$('#stage').style.background=`radial-gradient(120% 90% at 50% 0%,rgba(255,255,255,.18),transparent 60%),rgb(${rgb})`}
  /* 文字色：亮場景用墨綠，深場景與原始動畫上方用珍珠白 */
  const dp=-cam.pos[1];const dark=(fr&&irisV>=1)||(ptA>.5&&bgA<.5)||(cam.pos[1]<0&&dp>6.5);if(dark!==uiInkDark){document.documentElement.classList.toggle('ink-dark',dark);uiInkDark=dark}
  drawFg(cam,track(TR.amb,T)*bgA*(cam.pos[1]<0?1:0),dark);
  updText(T,cam);updLabels(T,{cam});
  const a=actAt(T);if(a!==uiAct){uiAct=a;$('#act').innerHTML=`<b>${String(a+1).padStart(2,'0')}</b><span>／09</span><em>${ACTS[a].name}</em>`;document.title=`${ACTS[a].name} · SEP 必要性檢測系統`}
  $('#bar i').style.transform=`scaleX(${(T/TOTAL).toFixed(4)})`;
  const full=!!(fr&&irisV>=1);$('#pill').hidden=!full;document.documentElement.classList.toggle('onframe',full);$('#pill').textContent=ST.interact?"互動中：滑鼠操作原始畫面 · 按 I 或點此返回敘事":"按 I 與原始畫面互動";
  timerTick(dt,a);perfTick(dt);
  requestAnimationFrame(frame)}

/* ---------- 效能自動降級 ---------- */
let perfDone=ST.lite||Q.has('hq');function perfTick(dt){if(perfDone||document.hidden)return;ST.fpsS.push(dt);if(ST.fpsS.length<120)return;const avg=ST.fpsS.slice(30).reduce((a,b)=>a+b,0)/90;perfDone=true;
  if(avg>1/26&&ST.glOK){setLite(true);toast('偵測到畫面較慢，已切換低效能模式（按 L 切回）')}}
function setLite(v){ST.lite=v;makeGL();resize();toast(v?'低效能模式：粒子減少、解析度降低':'標準畫質')}

/* ---------- 導覽（捲動、發表模式、按鍵） ---------- */
let tween=null,progScroll=false;
let userAt=0,held=false;['wheel','keydown','touchmove','pointerdown'].forEach(ev=>addEventListener(ev,()=>{userAt=performance.now()},{passive:true,capture:true}));
addEventListener('pointerdown',()=>held=true,true);addEventListener('pointerup',()=>held=false,true);
addEventListener('scroll',()=>{if(progScroll)return;
  /* 內嵌的檢測工具執行後會 scrollIntoView，連帶捲動本頁；不是觀眾自己捲的就還原，避免時間軸跳走 */
  if(!held&&performance.now()-userAt>600&&FR.some(f=>f.shown)){progScroll=true;scrollTo(0,ST.want*innerHeight);requestAnimationFrame(()=>progScroll=false);return}
  if(!ST.present){ST.want=clamp(scrollY/innerHeight,0,TOTAL);tween=null}},{passive:true});
function goT(T,dur){T=clamp(T,0,TOTAL);const from=ST.want;dur=dur??clamp(Math.abs(T-from)*1.05,1.4,4.2);   /* 發表模式每一步的轉場秒數 */tween={from,to:T,t0:performance.now(),dur:dur*1000*(ST.calm?.5:1)}}
(function tw(now){if(tween){const u=clamp((now-tween.t0)/tween.dur);ST.want=lerp(tween.from,tween.to,1-Math.pow(1-u,3));progScroll=true;scrollTo(0,ST.want*innerHeight);requestAnimationFrame(()=>progScroll=false);if(u>=1)tween=null}requestAnimationFrame(tw)})(performance.now());
function beatIdx(){const T=tween?tween.to:ST.want;let i=-1;BEATS.forEach((b,j)=>{if(b.T<=T+.02)i=j});return i}
function next(){const T=tween?tween.to:ST.want;const nb=BEATS.find(b=>b.T>T+.02);if(nb)goT(nb.T);else if(ST.T>=TOTAL-1.2)toDemo()}
function prev(){const T=tween?tween.to:ST.want;const pb=[...BEATS].reverse().find(b=>b.T<T-.02);goT(pb?pb.T:0)}
function jumpAct(n){const a=ACTS[n];if(!a)return;ST.hashOverride=null;const far=Math.abs(a.start-ST.T)>2.5;if(far){ST.T=a.start+a.beats[0]-.3;ST.want=ST.T}goT(a.start+a.beats[0],far?.8:undefined)}
function toDemo(){document.body.classList.add('leaving');setTimeout(()=>location.href='index.html#tool',ST.calm?50:700)}
/* 原始動畫的階段微調（[ ]）：在目前的模式內前後切換，不影響敘事位置 */
function nudgeOrig(dir){const base=stepTrack(HASH,ST.T),q=new URLSearchParams(ST.hashOverride&&ST.hashOverride.base===base?ST.hashOverride.h:base);const m=q.get('mode');
  if(m==="saturn"){q.set('phase',clamp(+q.get('phase')+dir,0,4))}else if(m==="net"){q.set('step',clamp(+q.get('step')+dir,0,3))}else if(m==="vortex"){q.set('year',clamp(+(q.get('year')||2020)+dir,2008,2023))}else return;
  ST.hashOverride={base,h:q.toString()};toast(m==="saturn"?`原始動畫：Phase ${q.get('phase')}`:m==="net"?`原始動畫：步驟 ${+q.get('step')+1}`:`原始動畫：${q.get('year')} 年`)}
function setOrig(h){ST.hashOverride={base:stepTrack(HASH,ST.T),h}}
function setPresent(v){ST.present=v;document.documentElement.classList.toggle('present',v);if(v){ST.want=ST.T=clamp(scrollY/innerHeight,0,TOTAL);ST.timer.on=true}toast(v?'正式發表模式：← → 空白鍵 換步 · 1–9 跳幕 · N 講稿 · B 黑幕 · F 全螢幕 · M 離開':'自由捲動模式')}
function toggleBlack(){ST.black=!ST.black;$('#black').classList.toggle('on',ST.black)}
function togglePause(){ST.paused=!ST.paused;toast(ST.paused?'已暫停（P 繼續）':'繼續');document.documentElement.classList.toggle('paused',ST.paused)}
function toggleFS(){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{})}
function toggleInteract(){ST.interact=!ST.interact;if(!ST.interact){window.focus()}toast(ST.interact?'可直接操作原始畫面；鍵盤焦點會進入畫面內，點右下角或按外框返回':'回到敘事控制')}
addEventListener('keydown',e=>{if(e.target.closest&&e.target.closest('input,textarea'))return;const k=e.key;
  if(k==="ArrowRight"||k==="PageDown"||k===" "||(ST.present&&k==="ArrowDown")){e.preventDefault();next()}
  else if(k==="ArrowLeft"||k==="PageUp"||(ST.present&&k==="ArrowUp")){e.preventDefault();prev()}
  else if(/^[1-9]$/.test(k))jumpAct(+k-1);
  else if(k==="f"||k==="F")toggleFS();else if(k==="b"||k==="B"||k==="."){toggleBlack()}else if(k==="n"||k==="N")openNotes();else if(k==="p"||k==="P")togglePause();
  else if(k==="m"||k==="M")setPresent(!ST.present);else if(k==="h"||k==="H"){ST.hud=!ST.hud;toast(ST.hud?'顯示原始動畫面板':'隱藏原始動畫面板')}
  else if(k==="i"||k==="I")toggleInteract();else if(k==="l"||k==="L")setLite(!ST.lite);
  else if(k==="]")nudgeOrig(1);else if(k==="[")nudgeOrig(-1);else if(k==="Home")goT(0);else if(k==="End")goT(TOTAL);
  else if(k==="Enter"&&ST.T>=TOTAL-1.8)toDemo()});
addEventListener('wheel',e=>{if(ST.present){e.preventDefault();if(Math.abs(e.deltaY)>20&&!tween){e.deltaY>0?next():prev()}}},{passive:false});
addEventListener('pointermove',e=>{ST.mouse=[e.clientX,e.clientY];ST.mouseAt=performance.now();document.documentElement.classList.remove('idle');clearTimeout(ST.idleT);ST.idleT=setTimeout(()=>document.documentElement.classList.add('idle'),2200)});
addEventListener('resize',resize);
$('#pill').onclick=toggleInteract;$('#toDemo')&&$('#toDemo').addEventListener('click',e=>{e.preventDefault();toDemo()});
addEventListener('blur',()=>{if(ST.interact)setTimeout(()=>{if(document.activeElement&&document.activeElement.tagName==="IFRAME")$('#pill').classList.add('warn')},0)});
addEventListener('focus',()=>$('#pill').classList.remove('warn'));

/* ---------- 講者視窗（另開視窗，不上投影） ---------- */
const bc=('BroadcastChannel' in window)?new BroadcastChannel('sep-present'):null;let notesWin=null;
function openNotes(){notesWin=window.open('present/notes.html','sep-notes','width=980,height=720');if(!notesWin)toast('瀏覽器擋住了講者視窗，請允許彈出視窗後再按 N');else toast('講者視窗已開啟：請拖到筆電螢幕')}
function cmd(m){if(!m)return;if(m.cmd==="next")next();else if(m.cmd==="prev")prev();else if(m.cmd==="act")jumpAct(m.n);else if(m.cmd==="black")toggleBlack();else if(m.cmd==="pause")togglePause();
  else if(m.cmd==="hud")ST.hud=!ST.hud;else if(m.cmd==="orig")setOrig(m.h);else if(m.cmd==="nudge")nudgeOrig(m.d);else if(m.cmd==="interact")toggleInteract();else if(m.cmd==="reset"){ST.timer={on:true,total:0,act:{}}}else if(m.cmd==="present")setPresent(!ST.present)}
if(bc)bc.onmessage=e=>cmd(e.data);window.PRESENT_CMD=cmd;
function state(){const a=actAt(ST.T),bi=beatIdx();return{T:ST.T,total:TOTAL,act:a,acts:ACTS.map(x=>({name:x.name,sec:x.sec,beats:x.beats.length})),beat:bi>=0&&BEATS[bi].act===a?BEATS[bi].j:-1,
  note:NOTES[a],next:NOTES[a+1]||"",timer:ST.timer,paused:ST.paused,black:ST.black,present:ST.present,hash:FR[0].el?ST.lastHash.ocean:"",frame:(FR.find(f=>f.shown)||{}).id||""}}
setInterval(()=>{const s=state();if(bc)bc.postMessage({state:s});try{if(notesWin&&!notesWin.closed&&notesWin.PRESENT_STATE)notesWin.PRESENT_STATE(s)}catch(e){}},250);
function timerTick(dt,a){if(!ST.timer.on||ST.paused)return;ST.timer.total+=dt;ST.timer.act[a]=(ST.timer.act[a]||0)+dt}

/* ---------- 提示 ---------- */
let toastT;function toast(s){const t=$('#toast');t.textContent=s;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),2600)}

/* ---------- 啟動 ---------- */
makeGL();resize();
const start=Q.get('act');if(start){const a=ACTS[+start-1];if(a){ST.T=ST.want=a.start+a.beats[0];requestAnimationFrame(()=>scrollTo(0,ST.want*innerHeight))}}
else{ST.want=ST.T=clamp(scrollY/innerHeight,0,TOTAL)}
if(Q.has('present'))setPresent(true);
document.fonts&&document.fonts.ready.then(layoutText);
requestAnimationFrame(t=>{last=t;requestAnimationFrame(frame)});
setTimeout(()=>document.documentElement.classList.add('ready'),60);
window.PRESENT_DEBUG={ST,goT,jumpAct,BEATS,setOrig};
})();
