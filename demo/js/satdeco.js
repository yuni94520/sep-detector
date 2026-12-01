/* ======== 土星錨點外圍：神殿星盤地面、副星盤、符文軌道環、浮空島、飛空艇（可拔除外掛）
   參考：神殿境界的黃銅星盤地面、東方浮空島與飛空艇。本體（行星、魚群、金色細環、直立環儀）不動，
   全部畫在本體後方；只有暗角畫在最上層。
   拿掉 ocean.html 裡 satdeco.js 那一行 <script>，土星頁回到原樣。
   顏色只用黃銅、暖白、深藍、岩灰，不用資料色；亂數一律 Math.random()，不影響魚的位置。 ======== */
window.SATDECO_OK=true;
const DECO={disc:null,ring:null,isle:[],ship:null,ph:-1,pulse:-1e9,shipX:Math.random()};
const BR=a=>`rgba(232,194,122,${a})`,BW=a=>`rgba(255,228,178,${a})`;

/* 一個符文：2–4 筆畫（直線、弧、點），沿圓周排列；不是任何真實文字 */
function decoGlyph(g,x,y,s,rot){
  g.save();g.translate(x,y);g.rotate(rot);g.beginPath();
  const n=2+Math.floor(Math.random()*3),q=()=>(Math.random()-.5)*s;
  for(let i=0;i<n;i++){const k=Math.random();
    if(k<.45){g.moveTo(q(),q());g.lineTo(q(),q())}
    else if(k<.78){const r=s*(.15+Math.random()*.28),cx=q()*.4,cy=q()*.4,a=Math.random()*6.28;g.moveTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r);g.arc(cx,cy,r,a,a+2+Math.random()*3)}
    else{const cx=q()*.6,cy=q()*.6;g.moveTo(cx+1.6,cy);g.arc(cx,cy,1.6,0,6.2832)}}
  g.stroke();g.restore()}

/* 星盤貼圖（俯視圓）：outer＝外圈菱形鏈＋符文帶＋刻度；inner＝輻條＋六芒星＋內圈符文＋星位點 */
function decoDisc(S,outer){const c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d'),C=S/2;g.translate(C,C);g.lineCap="round";
  const ring=(r,w,a)=>{g.strokeStyle=BR(Math.min(1,a*1.25));g.lineWidth=w*1.7;g.beginPath();g.arc(0,0,r*C,0,6.2832);g.stroke()};
  if(outer){
    ring(.995,3,.9);ring(.975,1.4,.6);
    g.lineWidth=3;g.strokeStyle=BR(.95);
    for(let i=0;i<90;i++){const a=i/90*6.2832,r=.945*C,d=C*.017;g.save();g.translate(Math.cos(a)*r,Math.sin(a)*r);g.rotate(a);g.beginPath();g.moveTo(-d*1.6,0);g.lineTo(0,-d);g.lineTo(d*1.6,0);g.lineTo(0,d);g.closePath();g.stroke();g.restore()}
    ring(.915,1.4,.55);ring(.84,2,.7);
    g.lineWidth=2.8;g.strokeStyle=BW(.9);for(let i=0;i<64;i++){const a=i/64*6.2832,r=.877*C;decoGlyph(g,Math.cos(a)*r,Math.sin(a)*r,C*.05,a+Math.PI/2)}
    g.strokeStyle=BR(.75);g.lineWidth=2;g.beginPath();
    for(let i=0;i<240;i++){const a=i/240*6.2832,l=i%20===0?.04:i%5===0?.02:.01;g.moveTo(Math.cos(a)*.84*C,Math.sin(a)*.84*C);g.lineTo(Math.cos(a)*(.84-l)*C,Math.sin(a)*(.84-l)*C)}g.stroke();
  }else{
    ring(.76,2.2,.75);ring(.735,1,.45);
    g.strokeStyle=BR(.7);g.lineWidth=2.2;g.beginPath();for(let i=0;i<12;i++){const a=i/12*6.2832;g.moveTo(Math.cos(a)*.3*C,Math.sin(a)*.3*C);g.lineTo(Math.cos(a)*.735*C,Math.sin(a)*.735*C)}g.stroke();
    for(let i=0;i<12;i++){const a=(i+.5)/12*6.2832,x=Math.cos(a)*.68*C,y=Math.sin(a)*.68*C;g.strokeStyle=BR(.6);g.lineWidth=1.4;g.beginPath();g.arc(x,y,C*.022,0,6.2832);g.stroke();g.fillStyle=BW(.8);g.beginPath();g.arc(x,y,C*.006,0,6.2832);g.fill()}
    g.strokeStyle=BR(.8);g.lineWidth=2.4;
    for(const o of [0,Math.PI]){g.beginPath();for(let k=0;k<3;k++){const a=o-Math.PI/2+k*2.0944,x=Math.cos(a)*.735*C,y=Math.sin(a)*.735*C;k?g.lineTo(x,y):g.moveTo(x,y)}g.closePath();g.stroke()}
    ring(.56,1.6,.6);ring(.5,1,.4);
    g.lineWidth=2.2;g.strokeStyle=BW(.8);for(let i=0;i<40;i++){const a=i/40*6.2832,r=.53*C;decoGlyph(g,Math.cos(a)*r,Math.sin(a)*r,C*.03,a+Math.PI/2)}
    g.fillStyle=BW(.7);for(let i=0;i<24;i++){const a=Math.random()*6.2832,r=(.58+Math.random()*.12)*C;g.beginPath();g.arc(Math.cos(a)*r,Math.sin(a)*r,1.5+Math.random()*2,0,6.2832);g.fill()}
    ring(.34,2,.6);ring(.31,1,.35)}
  return c}

/* 浮空島貼圖：岩體＋地表＋樓閣＋燈火＋瀑布 */
function decoIsland(tiers,fall){const Wd=420,Hd=560,c=document.createElement('canvas');c.width=Wd;c.height=Hd;const g=c.getContext('2d');g.translate(Wd/2,170);
  // 岩體（下方鋸齒收尖）
  const pts=[];for(let i=0;i<=26;i++){const u=i/26,x=-150+u*300,base=1-Math.pow(Math.abs(u-.5)*2,1.6);pts.push([x+(Math.random()-.5)*10,8+base*(300+Math.random()*60)*(.7+.3*Math.random())])}
  const rock=g.createLinearGradient(0,0,0,360);rock.addColorStop(0,"rgb(62,76,102)");rock.addColorStop(.5,"rgb(30,38,56)");rock.addColorStop(1,"rgb(12,15,26)");
  g.fillStyle=rock;g.beginPath();g.moveTo(-152,4);pts.forEach(([x,y])=>g.lineTo(x,y));g.lineTo(152,4);g.closePath();g.fill();
  g.strokeStyle=BR(.28);g.lineWidth=1.2;g.beginPath();g.moveTo(-152,4);pts.slice(0,9).forEach(([x,y])=>g.lineTo(x,y));g.stroke();
  for(let i=0;i<14;i++){const x=(Math.random()-.5)*220,y=40+Math.random()*160;g.strokeStyle="rgba(10,14,24,.6)";g.beginPath();g.moveTo(x,y);g.lineTo(x+(Math.random()-.5)*30,y+20+Math.random()*40);g.stroke()}
  // 地表與樹叢
  g.fillStyle="rgb(40,62,66)";g.beginPath();g.ellipse(0,4,152,26,0,0,6.2832);g.fill();
  g.strokeStyle=BW(.35);g.lineWidth=1.5;g.beginPath();g.ellipse(0,4,152,26,0,Math.PI*1.05,Math.PI*1.7);g.stroke();
  for(let i=0;i<16;i++){const x=(Math.random()-.5)*260,y=(Math.random()-.5)*26,r=6+Math.random()*10;g.fillStyle=Math.random()<.5?"rgb(26,50,48)":"rgb(34,62,56)";g.beginPath();g.arc(x,y-r*.5,r,0,6.2832);g.fill()}
  // 樓閣：逐層向上，屋簷上翹
  let y=0;const roof=(w,yy,col)=>{g.fillStyle=col;g.beginPath();g.moveTo(-w/2-16,yy);g.quadraticCurveTo(-w/2,yy-5,-w/4,yy-17);g.lineTo(w/4,yy-17);g.quadraticCurveTo(w/2,yy-5,w/2+16,yy);g.closePath();g.fill();
    g.strokeStyle=BR(.65);g.lineWidth=1.3;g.beginPath();g.moveTo(-w/2-16,yy);g.quadraticCurveTo(-w/2,yy-5,-w/4,yy-17);g.lineTo(w/4,yy-17);g.quadraticCurveTo(w/2,yy-5,w/2+16,yy);g.stroke()};
  for(let i=0;i<tiers;i++){const w=96-i*22,h=24;g.fillStyle="rgb(44,38,46)";g.fillRect(-w/2,y-h,w,h);
    g.save();g.shadowColor="rgba(255,190,120,.9)";g.shadowBlur=8;g.fillStyle=BW(.9);for(let k=-1;k<=1;k++)g.fillRect(k*w*.25-3,y-h+8,6,9);g.restore();
    y-=h;roof(w,y,"rgb(28,26,36)");y-=17}
  g.strokeStyle=BR(.8);g.lineWidth=1.5;g.beginPath();g.moveTo(0,y);g.lineTo(0,y-18);g.stroke();g.fillStyle=BW(.9);g.beginPath();g.arc(0,y-20,2.5,0,6.2832);g.fill();
  // 小屋
  g.fillStyle="rgb(40,36,44)";g.fillRect(70,-14,40,14);roof(40,-14,"rgb(28,26,36)");
  // 瀑布
  if(fall){const fx=126,fg=g.createLinearGradient(0,6,0,260);fg.addColorStop(0,"rgba(225,238,255,.75)");fg.addColorStop(1,"rgba(225,238,255,0)");g.fillStyle=fg;g.fillRect(fx,6,7,250);
    const m=g.createRadialGradient(fx+4,230,0,fx+4,230,46);m.addColorStop(0,"rgba(225,238,255,.18)");m.addColorStop(1,"rgba(225,238,255,0)");g.fillStyle=m;g.fillRect(fx-44,184,96,96)}
  return c}

/* 飛空艇貼圖（朝右）：氣囊＋骨架＋吊艙＋螺旋槳＋燈火 */
function decoShip(){const c=document.createElement('canvas');c.width=300;c.height=220;const g=c.getContext('2d');
  const env=g.createLinearGradient(0,22,0,130);env.addColorStop(0,"rgb(196,150,96)");env.addColorStop(.55,"rgb(122,86,56)");env.addColorStop(1,"rgb(58,40,30)");
  g.fillStyle=env;g.beginPath();g.ellipse(150,76,104,52,0,0,6.2832);g.fill();
  g.strokeStyle="rgba(40,26,18,.6)";g.lineWidth=1.4;for(let k=-3;k<=3;k++){g.beginPath();g.ellipse(150,76,Math.abs(k)*30+4,52,0,-Math.PI/2,Math.PI/2,k<0);g.stroke()}
  g.strokeStyle=BW(.55);g.lineWidth=2;g.beginPath();g.ellipse(150,76,104,52,0,Math.PI*1.15,Math.PI*1.6);g.stroke();
  g.fillStyle="rgb(70,50,36)";g.beginPath();g.moveTo(46,70);g.lineTo(14,46);g.lineTo(24,76);g.lineTo(14,104);g.closePath();g.fill();
  g.strokeStyle="rgba(200,170,130,.55)";g.lineWidth=1;g.beginPath();for(const x of [116,138,162,184]){g.moveTo(x,124);g.lineTo(x+(x<150?6:-6),150)}g.stroke();
  g.fillStyle="rgb(52,38,30)";g.fillRect(110,150,82,26);g.fillStyle="rgb(36,26,22)";g.fillRect(104,174,94,6);
  g.save();g.shadowColor="rgba(255,190,120,1)";g.shadowBlur=10;g.fillStyle=BW(.95);for(const x of [122,142,162,180])g.fillRect(x-4,156,8,9);g.restore();
  g.fillStyle="rgba(200,190,170,.25)";g.beginPath();g.ellipse(98,162,4,18,0,0,6.2832);g.fill();
  const lg=g.createRadialGradient(150,190,0,150,190,40);lg.addColorStop(0,"rgba(255,200,130,.35)");lg.addColorStop(1,"rgba(255,200,130,0)");g.fillStyle=lg;g.fillRect(110,150,80,70);
  return c}

function decoBuild(){DECO.disc=decoDisc(1600,false);DECO.ring=decoDisc(1600,true);
  DECO.isle=[decoIsland(3,true),decoIsland(2,false),decoIsland(1,true)];DECO.ship=decoShip()}

function decoDraw(img,cx,cy,r,fl,rot,a){ctx.save();ctx.translate(cx,cy);ctx.scale(1,fl);ctx.rotate(rot);ctx.globalAlpha=a;ctx.drawImage(img,-r,-r,r*2,r*2);ctx.restore()}

/* 本體後方：在 drawCosmos 之後、drawThalBack 之前呼叫 */
function decoBack(t,now){if(!DECO.disc)decoBuild();
  const R=SAT.R,x=SAT.x,y=SAT.y,narrow=W<860,sp=reduce?0:1,s=Math.max(.45,Math.min(1.25,R/211));
  if(DECO.ph!==phase){if(DECO.ph>=0)DECO.pulse=now;DECO.ph=phase}
  const pk=Math.max(0,1-(now-DECO.pulse)/1400);
  const pad=COS.pad||60,dx=Math.sin(t*.000045)*pad*.6,dy=Math.cos(t*.00003)*pad*.4;
  ctx.save();
  // 浮空島（遠景，帶視差，緩慢上下浮動）
  if(!narrow){const isl=[[.075,.66,.62,0],[.27,.33,.34,2],[.635,.17,.3,4]];
    isl.forEach(([fx,fy,k,ph],i)=>{const img=DECO.isle[i],w=img.width*k*s,h=img.height*k*s,bx=fx*W+dx*(.3+k*.4),by=fy*H+dy*(.3+k*.4)+Math.sin(now*.0005*sp+ph)*6*s;
      ctx.globalAlpha=.55+k*.45;ctx.drawImage(img,bx-w/2,by-h*.3,w,h)});
    // 飛空艇：約 80 秒橫越一次
    const u=(DECO.shipX+now*.0000125*sp)%1,sk=.42*s*(.8+u*.4),sw=DECO.ship.width*sk,sh=DECO.ship.height*sk,sx=-sw+u*(W+sw*2),sy=H*.27+Math.sin(now*.0007*sp)*5*s+dy*.5;
    ctx.globalAlpha=.85;ctx.drawImage(DECO.ship,sx,sy,sw,sh)}
  ctx.globalAlpha=1;
  // 神殿地面：深藍光暈＋主星盤（內外層反向）＋副星盤
  const fy=y+R*1.95,fr=R*3.6,fl=.22;
  const fg=ctx.createRadialGradient(x,fy,0,x,fy,fr);fg.addColorStop(0,"rgba(40,64,140,.30)");fg.addColorStop(.7,"rgba(24,36,90,.16)");fg.addColorStop(1,"rgba(10,16,40,0)");
  ctx.fillStyle=fg;ctx.beginPath();ctx.ellipse(x,fy,fr,fr*fl,0,0,6.2832);ctx.fill();
  const glow=.82+.18*pk;
  decoDraw(DECO.ring,x,fy,fr,fl,now*.00002*sp,glow*.8);
  decoDraw(DECO.disc,x,fy,fr,fl,-now*.00004*sp,glow);
  if(!narrow&&!LQ){decoDraw(DECO.disc,x-R*3.7,y+R*2.15,R*1.5,fl,now*.00006*sp,.45);decoDraw(DECO.ring,x+R*3.5,y+R*2.35,R*1.3,fl,-now*.00005*sp,.4)}
  // 換階段：星盤盪開一圈光紋
  if(pk>0){const rr=fr*(.3+.75*(1-pk));ctx.strokeStyle=BW(.7*pk);ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(x,fy,rr,rr*fl,0,0,6.2832);ctx.stroke()}
  // 符文軌道環（沿土星環平面；前半被本體遮住）
  if(!LQ){ctx.save();ctx.translate(x,y);ctx.rotate(-.09);ctx.scale(1,.2);ctx.rotate(now*.000015*sp);ctx.globalAlpha=.38;const rr=R*(narrow?2.9:3.05);ctx.drawImage(DECO.ring,-rr,-rr,rr*2,rr*2);ctx.restore()}
  ctx.restore()}

/* 最上層：只有暗角（畫面四周微暗，視線集中在本體）；在 drawSatFX 之後呼叫 */
function decoFront(){ctx.save();ctx.setTransform(DPR,0,0,DPR,0,0);
  const v=ctx.createRadialGradient(W/2,H*.52,Math.min(W,H)*.35,W/2,H*.52,Math.hypot(W,H)*.62);v.addColorStop(0,"rgba(2,4,12,0)");v.addColorStop(1,"rgba(2,4,12,.5)");
  ctx.fillStyle=v;ctx.fillRect(0,0,W,H);ctx.restore()}
