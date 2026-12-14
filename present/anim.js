/* ======== 真實動作粒子（外掛，window.ANIM_OK）========
   粒子的身體動作直接來自真實素材，每一幀在 CPU 上算出位置再寫回粒子：
   - 鯊魚（第七幕，kind 16）：3D 模型的骨架游動動畫，由 tools/present_anim.py 從 .glb 烘焙（"skin" 格式）。
     模型 “Animated Swimming Great White Shark Loop” by LasquetiSpice，CC BY 4.0（頁面第七幕有署名）。
   - 座頭鯨（第一幕，kind 17）：側面游泳影片（Gemini Veo 生成）逐格追蹤的一個擺尾週期，
     由 tools/present_video.py 產生（"pca" 格式：平均形狀＋幾個主成分形狀，每格只存係數）。
   - 鯨鯊（第八幕，kind 13）：側面游泳影片，前方的專利號粒子保持不動。
   - 海豚（第九幕，kind 18）：同上，從下方仰看、頭朝上往水面游的影片。
   沒有資料檔或拿掉這行 <script> 時，退回 shapes.js 的靜態造型，頁面照常運作。 */
window.ANIM_OK=true;
(function(){
  const SRC=window.PRESENT_ANIM||{},CACHE={};
  function b64(s){const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
  function i16(s,r){const q=new Int16Array(b64(s).buffer),o=new Float32Array(q.length),k=(r[1]-r[0])/65535;for(let i=0;i<q.length;i++)o[i]=(q[i]+32768)*k+r[0];return o}
  function bbox(c){let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let i=0;i<c.S;i++)for(let a=0;a<3;a++){const v=c.out[i*3+a];if(v<lo[a])lo[a]=v;if(v>hi[a])hi[a]=v}return lo.map((v,a)=>(v+hi[a])/2)}

  /* 骨架格式：S 個表面點（靜止位置＋4 根骨頭權重），F 格 × J 根骨頭的 3x4 矩陣 */
  function decodeSkin(d){const S=d.S,pk=b64(d.smp),M=new Float32Array(b64(d.mat).buffer),pos=new Float32Array(S*3),jw=new Uint8Array(S*4),ww=new Float32Array(S*4),lum=new Float32Array(S);
    const dv=new DataView(pk.buffer);
    for(let i=0;i<S;i++){const o=i*15;for(let a=0;a<3;a++){const q=dv.getInt16(o+a*2,true);pos[i*3+a]=(q+32768)/65535*(d.pmax[a]-d.pmin[a])+d.pmin[a]}
      for(let k=0;k<4;k++){jw[i*4+k]=pk[o+6+k];ww[i*4+k]=pk[o+10+k]/255}lum[i]=pk[o+14]/255}
    const c={S,F:d.F,dur:d.dur,lum,out:new Float32Array(S*3),cur:new Float32Array(d.J*12)};
    c.pose=ph=>{const F=c.F,J=d.J,f=((ph%1)+1)%1*F,f0=Math.floor(f)%F,f1=(f0+1)%F,u=f-Math.floor(f),cur=c.cur,o=c.out;
      for(let i=0,a=f0*J*12,b=f1*J*12;i<J*12;i++)cur[i]=M[a+i]*(1-u)+M[b+i]*u;
      for(let i=0;i<S;i++){const x=pos[i*3],y=pos[i*3+1],z=pos[i*3+2];let X=0,Y=0,Z=0;
        for(let k=0;k<4;k++){const w=ww[i*4+k];if(!w)continue;const m=jw[i*4+k]*12;
          X+=w*(cur[m]*x+cur[m+1]*y+cur[m+2]*z+cur[m+3]);Y+=w*(cur[m+4]*x+cur[m+5]*y+cur[m+6]*z+cur[m+7]);Z+=w*(cur[m+8]*x+cur[m+9]*y+cur[m+10]*z+cur[m+11])}
        o[i*3]=X;o[i*3+1]=Y;o[i*3+2]=Z}};
    return c}
  /* 影片格式：位置＝平均形狀＋Σ 係數×主成分形狀（x、y），z＝輪廓厚度（固定） */
  function decodePca(d){const S=d.S,K=d.K,mean=i16(d.mean,d.mr),basis=i16(d.basis,d.br),z=i16(d.z,d.zr),lu=b64(d.lum),lum=new Float32Array(S);for(let i=0;i<S;i++)lum[i]=lu[i]/255;
    const c={S,F:d.F,dur:d.dur,lum,out:new Float32Array(S*3),cf:new Float32Array(K),thick:1};
    c.pose=ph=>{const F=c.F,f=((ph%1)+1)%1*F,f0=Math.floor(f)%F,f1=(f0+1)%F,u=f-Math.floor(f),cf=c.cf,o=c.out,th=c.thick;
      for(let k=0;k<K;k++)cf[k]=d.coef[f0*K+k]*(1-u)+d.coef[f1*K+k]*u;
      for(let i=0;i<S;i++){let X=mean[i],Y=mean[S+i];for(let k=0;k<K;k++){const b=k*2*S;X+=cf[k]*basis[b+i];Y+=cf[k]*basis[b+S+i]}o[i*3]=X;o[i*3+1]=Y;o[i*3+2]=z[i]*th}};
    return c}
  function decode(name){if(CACHE[name])return CACHE[name];const d=SRC[name];if(!d)return null;
    const c=d.type==="pca"?decodePca(d):decodeSkin(d);c.pose(0);c.ctr=bbox(c);return CACHE[name]=c}

  /* 造型：N 個粒子對應到 S 個取樣點（重複者加微小固定偏移）；亮度取自素材（深色背、淺色腹） */
  /* o.base：先用靜態造型建好整個陣列，只把 o.on(k) 為真的粒子換成動畫（例：鯨鯊前方的專利號保持不動）；o.off：整體平移 */
  function animShape(name,N,o,fallback){const c=decode(name);if(!c)return fallback(N);if(o.thick)c.thick=o.thick;
    const out=o.base?o.base(N):new Float32Array(N*4),idx=new Int32Array(N),jit=new Float32Array(N*3);let s=97;const r=()=>(s=(s*16807)%2147483647)/2147483647;
    for(let k=0,m=0;k<N;k++){if(o.on&&!o.on(out,k)){idx[k]=-1;continue}const i=m<c.S?m:Math.floor(r()*c.S);m++;idx[k]=i;const rad=k<c.S?0:(o.jit||.011)*Math.cbrt(r());const th=r()*6.283,ph=Math.acos(2*r()-1);
      jit[k*3]=rad*Math.sin(ph)*Math.cos(th);jit[k*3+1]=rad*Math.sin(ph)*Math.sin(th);jit[k*3+2]=rad*Math.cos(ph);out[k*4+3]=Math.min(.93,.3+.63*Math.pow(c.lum[i],1.15))}
    out.anim={c,idx,jit,len:o.len,rate:o.rate||1,ph:-1,off:[0,0,0]};
    if(o.headTo){/* 讓動物頭部（最前 5%）的高度對齊指定點 */c.pose(0);let n=0,y=0,xmax=-1e9;for(let i=0;i<c.S;i++)xmax=Math.max(xmax,c.out[i*3]);for(let i=0;i<c.S;i++)if(c.out[i*3]>xmax-.05){y+=c.out[i*3+1];n++}
      out.anim.off[1]=o.headTo[1]-(y/n-c.ctr[1])*o.len}
    animPose(out,0);return out}
  /* 依時間擺出姿勢；回傳 true 表示內容有變，需重新上傳 */
  function animPose(arr,t){const A=arr&&arr.anim;if(!A)return false;const ph=t*A.rate/A.c.dur;if(Math.abs(ph-A.ph)<1e-4)return false;A.ph=ph;
    const c=A.c;c.pose(ph);const o=c.out,ctr=c.ctr,L=A.len,idx=A.idx,j=A.jit,N=idx.length,f=A.off;
    for(let k=0;k<N;k++){if(idx[k]<0)continue;const i=idx[k]*3;arr[k*4]=(o[i]-ctr[0]+j[k*3])*L+f[0];arr[k*4+1]=(o[i+1]-ctr[1]+j[k*3+1])*L+f[1];arr[k*4+2]=(o[i+2]-ctr[2]+j[k*3+2])*L+f[2]}
    return true}
  window.ANIM={animShape,animPose};
  if(window.SHAPES){
    const fs=SHAPES.shark||SHAPES.whale;SHAPES.shark=N=>animShape("shark",N,{len:10},fs);
    /* 座頭鯨：影片一個擺尾週期 3.4 秒，放慢到文獻的 0.24 Hz（約 4.2 秒一次） */
    /* 海豚：從下方仰看、頭朝上的游泳影片（3.5 次擺尾 4.4 秒，約 0.8 Hz） */
    const fd=SHAPES.dolphin;SHAPES.dolphinV=N=>animShape("dolphin",N,{len:9,thick:1,jit:.006},fd);
    /* 鯨鯊（第八幕）：身體換成影片動作，前方的高通專利號（g＝1 的粒子）不動；頭部高度對齊專利號 */
    const fw=SHAPES.whaleLight;if(window.SHAPE_INFO)SHAPES.whaleLight=N=>animShape("whaleshark",N,{len:12,thick:1,jit:.006,base:fw,on:(a,k)=>a[k*4+3]<.999,headTo:SHAPE_INFO.ORB},fw);
    const fh=SHAPES.whale;SHAPES.humpback=N=>animShape("humpback",N,{len:12,thick:1,rate:3.375/4.17,jit:.006},fh);}
})();
