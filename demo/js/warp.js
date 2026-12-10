/* ======== 換場動效（外掛，可拔除）========
   切換五個分頁時，像鏡頭穿越空間：舊畫面被「拍下來」往外衝出（殘影），新畫面以推軌／甩鏡／升降／翻滾進場，
   同時有光軌掃過、一道衝擊環與輕微震動，面板依序交錯進場。結束後畫面與原本完全相同。
   - 只動 transform / opacity / clip-path 與 SVG 筆劃位移；每次換場只拍一次快照，不在每幀建立畫布或讀版面。
   - 由 ui.js 的 setMode() 開頭呼叫：if(window.WARP_OK)warpMode(m,mode)。拿掉 ocean.html 裡這一行 <script>，頁面照常運作。
   - 光軌與衝擊環只用白／銀色，不用資料色（青 #22e3ff、金 #ffd166、靛 #6a5cff）。
   - 系統「減少動態效果」時只保留 0.25 秒淡入淡出；LQ（流暢畫質）時光軌減半、不用裁切。 */
window.WARP_OK=true;
const WARP={
  EASE_PUSH:'cubic-bezier(0.16, 1, 0.3, 1)',   // 進場：快起、強慣性、乾脆煞車
  EASE_EXIT:'cubic-bezier(0.7, 0, 0.84, 0)',   // 舊畫面加速衝出
  DUR_EXIT:460, DUR_ENTER:900,                 // 毫秒
  STAGGER:60, ITEM_DELAY:160, ITEM_SHIFT:46, ITEM_TILT:4,   // 面板交錯進場
  TRAILS:16, DUR_TRAIL:560, IMPACT_AT:0.28, SHAKE_PX:6, SHAKE_MS:220,
  ORDER:["ocean","vortex","saturn","net","eco"],            // 分頁順序，決定前進／後退方向
  CAM:{ocean:"dolly",vortex:"roll",saturn:"crane",net:"whip",eco:"dolly"},   // 每個分頁的進場鏡頭
  runs:[],busy:0};
(function(){
  const NS='http://www.w3.org/2000/svg',sea=document.getElementById('sea');
  const snap=document.createElement('canvas');snap.id='warpSnap';snap.setAttribute('aria-hidden','true');
  const svg=document.createElementNS(NS,'svg');svg.id='warpTrails';svg.setAttribute('viewBox','0 0 1600 900');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');
  const ring=document.createElement('div');ring.id='warpRing';ring.setAttribute('aria-hidden','true');
  const line=document.createElement('div');line.id='warpLine';line.setAttribute('aria-hidden','true');
  sea.after(snap,svg,ring,line);
  const paths=Array.from({length:WARP.TRAILS},()=>{const p=document.createElementNS(NS,'path');p.setAttribute('pathLength','1');svg.appendChild(p);return p});
  Object.assign(WARP,{snap,svg,ring,line,paths});
})();
const warpReduce=matchMedia('(prefers-reduced-motion: reduce)');
const warpR=(a,b)=>a+Math.random()*(b-a);
const WARP_CAMS={
  dolly:{out:d=>[{transform:'scale(1)',opacity:1},{transform:`scale(${d>0?1.5:.72})`,opacity:0}],
         in:d=>[{transform:`scale(${d>0?.8:1.25})`,clipPath:'circle(10% at 50% 50%)'},{transform:'scale(1)',clipPath:'circle(75% at 50% 50%)'}]},
  whip:{out:d=>[{transform:'translate3d(0,0,0) skewX(0deg)',opacity:1},{transform:`translate3d(${-d*55}vw,0,0) skewX(${d*10}deg)`,opacity:0}],
        in:d=>[{transform:`translate3d(${d*40}vw,0,0) skewX(${-d*9}deg)`,clipPath:d>0?'inset(0 0 0 100%)':'inset(0 100% 0 0)'},{transform:'translate3d(0,0,0) skewX(0deg)',clipPath:'inset(0 0 0 0)'}]},
  crane:{out:d=>[{transform:'translate3d(0,0,0)',opacity:1},{transform:`translate3d(0,${d*40}vh,0) scale(.92)`,opacity:0}],
         in:d=>[{transform:`translate3d(0,${-d*30}vh,0) scale(1.06)`,clipPath:d>0?'inset(0 0 100% 0)':'inset(100% 0 0 0)'},{transform:'translate3d(0,0,0) scale(1)',clipPath:'inset(0 0 0 0)'}]},
  roll:{out:d=>[{transform:'rotate(0deg) scale(1)',opacity:1},{transform:`rotate(${-d*10}deg) scale(1.3)`,opacity:0}],
        in:d=>[{transform:`rotate(${d*6}deg) scale(.86)`,clipPath:d>0?'polygon(100% 0,100% 0,100% 100%,100% 100%)':'polygon(0 0,0 0,0 100%,0 100%)'},{transform:'rotate(0deg) scale(1)',clipPath:'polygon(0 0,100% 0,100% 100%,0 100%)'}]}};
function warpTrail(type,d){const cx=800,cy=450;
  if(type==="whip"){const y=warpR(60,840),b=warpR(-40,40);return d>0?`M1750 ${y} Q800 ${y+b} -150 ${y+b*.5}`:`M-150 ${y} Q800 ${y+b} 1750 ${y+b*.5}`}
  if(type==="crane"){const x=warpR(80,1520),b=warpR(-30,30);return d>0?`M${x} -150 Q${x+b} 450 ${x+b*.4} 1050`:`M${x} 1050 Q${x+b} 450 ${x+b*.4} -150`}
  if(type==="roll"){const r=warpR(220,640),a0=warpR(0,6.283),a1=a0+warpR(.6,1.4)*d;return `M${cx+Math.cos(a0)*r} ${cy+Math.sin(a0)*r*.62} A${r} ${r*.62} 0 0 ${d>0?1:0} ${cx+Math.cos(a1)*r} ${cy+Math.sin(a1)*r*.62}`}
  const a=warpR(0,6.283),r0=warpR(60,200),r1=warpR(760,1150),sx=Math.cos(a),sy=Math.sin(a)*.62;
  return d>0?`M${cx+sx*r0} ${cy+sy*r0} L${cx+sx*r1} ${cy+sy*r1}`:`M${cx+sx*r1} ${cy+sy*r1} L${cx+sx*r0} ${cy+sy*r0}`}
const warpTrack=a=>(WARP.runs.push(a),a);
function warpMode(m,prev){
  if(m===prev||!WARP.snap)return;
  WARP.runs.forEach(a=>{try{a.cancel()}catch(e){}});WARP.runs=[];clearTimeout(WARP.busy);
  const O=WARP.ORDER,d=O.indexOf(m)>=O.indexOf(prev)?1:-1,type=d>0?WARP.CAM[m]:WARP.CAM[prev]||"dolly",snap=WARP.snap;
  /* 1) 拍下舊畫面（每次換場一次，不是每幀） */
  let hasSnap=false;try{if(cv.width&&cv.height){if(snap.width!==cv.width||snap.height!==cv.height){snap.width=cv.width;snap.height=cv.height}
    const g=snap.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,snap.width,snap.height);g.drawImage(cv,0,0);hasSnap=true}}catch(e){}
  snap.style.visibility=hasSnap?'visible':'hidden';
  if(warpReduce.matches){if(hasSnap)warpTrack(snap.animate([{opacity:1},{opacity:0}],{duration:250,fill:'forwards'}));WARP.busy=setTimeout(warpDone,300);return}
  /* 2) 舊畫面往外衝出、新畫面推進 */
  const C=WARP_CAMS[type];
  if(hasSnap)warpTrack(snap.animate(C.out(d),{duration:WARP.DUR_EXIT,easing:WARP.EASE_EXIT,fill:'forwards'}));
  const enter=LQ?C.in(d).map(k=>{const o=Object.assign({},k);delete o.clipPath;return o}):C.in(d);
  warpTrack(cv.animate(enter,{duration:WARP.DUR_ENTER,easing:WARP.EASE_PUSH}));
  /* 3) 光軌 */
  const n=LQ?Math.ceil(WARP.TRAILS/2):WARP.TRAILS;
  WARP.paths.forEach((p,i)=>{if(i>=n)return;p.setAttribute('d',warpTrail(type,d));const hi=i%5===0,len=warpR(.12,.3);
    p.style.strokeWidth=hi?2:warpR(.6,1.4);p.style.stroke=hi?'rgba(255,255,255,.95)':(i%2?'rgba(225,235,245,.7)':'rgba(190,205,220,.55)');p.style.strokeDasharray=`${len} 2`;
    warpTrack(p.animate([{strokeDashoffset:len,opacity:0},{opacity:1,offset:.25},{strokeDashoffset:-1,opacity:0}],{duration:WARP.DUR_TRAIL*warpR(.8,1.2),delay:i*14+warpR(0,60),easing:'cubic-bezier(0.22, 1, 0.36, 1)'}))});
  /* 4) 衝擊：細環＋橫線＋輕微震動（疊加在推進之上） */
  const at=WARP.DUR_ENTER*WARP.IMPACT_AT,s=WARP.SHAKE_PX;
  warpTrack(WARP.ring.animate([{transform:'scale(.15)',opacity:.8},{transform:'scale(1.2)',opacity:0}],{duration:560,delay:at,easing:WARP.EASE_PUSH}));
  warpTrack(WARP.line.animate([{transform:'scaleX(0)',opacity:1},{transform:'scaleX(1)',opacity:.8,offset:.4},{transform:'scaleX(1)',opacity:0}],{duration:420,delay:at,easing:WARP.EASE_PUSH}));
  warpTrack(cv.animate([{transform:'translate3d(0,0,0)'},{transform:`translate3d(${-s}px,${s*.5}px,0)`},{transform:`translate3d(${s*.6}px,${-s*.4}px,0)`},{transform:`translate3d(${-s*.3}px,${s*.2}px,0)`},{transform:'translate3d(0,0,0)'}],
    {duration:WARP.SHAKE_MS,delay:at,easing:'cubic-bezier(.3,.7,.4,1)',composite:'add'}));
  /* 5) 面板交錯進場：等 setMode 切好面板後（下一幀）再做；transform 用 composite:add，疊在面板原本的位置上 */
  requestAnimationFrame(()=>{const els=[...document.querySelectorAll('.hud,#cine,#eco')].filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility!=="hidden");
    const S=WARP.ITEM_SHIFT,T=WARP.ITEM_TILT;
    const from=type==="whip"?`translate3d(${d*S*1.5}px,0,0) skewX(${-d*T}deg)`:type==="crane"?`translate3d(0,${-d*S}px,0)`:type==="roll"?`translate3d(${d*S}px,${S*.4}px,0) rotate(${d*T*.6}deg)`:`translate3d(0,${S*.6}px,0) scale(.96)`;
    els.forEach((el,i)=>{const op=getComputedStyle(el).opacity;
      warpTrack(el.animate([{transform:from},{transform:'translate3d(0,0,0)'}],{duration:760,delay:WARP.ITEM_DELAY+i*WARP.STAGGER,easing:WARP.EASE_PUSH,fill:'backwards',composite:'add'}));
      warpTrack(el.animate([{opacity:0},{opacity:op}],{duration:520,delay:WARP.ITEM_DELAY+i*WARP.STAGGER,easing:WARP.EASE_PUSH,fill:'backwards'}))})});
  WARP.busy=setTimeout(warpDone,WARP.DUR_ENTER+WARP.ITEM_DELAY+8*WARP.STAGGER+800)}
function warpDone(){WARP.runs.forEach(a=>{try{a.cancel()}catch(e){}});WARP.runs=[];WARP.snap.style.visibility='hidden'}
