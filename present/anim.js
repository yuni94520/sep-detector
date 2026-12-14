/* ======== 骨架動畫粒子（外掛，window.ANIM_OK）========
   把真實 3D 動物模型的游動動畫（tools/present_anim.py 從 .glb 烘焙成 present/assets/anim_<名>.js）
   每一幀在 CPU 上做骨架蒙皮，寫回粒子位置；所以粒子的身體動作就是模型的真實游動（尾鰭擺動、身體側彎、胸鰭）。
   目前：鯊魚（第七幕）。模型：“Animated Swimming Great White Shark Loop” by LasquetiSpice，CC-BY-4.0。
   沒有資料檔時 SHAPES.shark 退回程式生成的靜態造型，頁面照常運作。 */
window.ANIM_OK=true;
(function(){
  const SRC=window.PRESENT_ANIM||{},CACHE={};
  function b64(s){const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
  function decode(name){if(CACHE[name])return CACHE[name];const d=SRC[name];if(!d)return null;
    const S=d.S,pk=b64(d.smp),M=new Float32Array(b64(d.mat).buffer),pos=new Float32Array(S*3),jw=new Uint8Array(S*4),ww=new Float32Array(S*4),lum=new Float32Array(S);
    const dv=new DataView(pk.buffer);
    for(let i=0;i<S;i++){const o=i*15;for(let a=0;a<3;a++){const q=dv.getInt16(o+a*2,true);pos[i*3+a]=(q+32768)/65535*(d.pmax[a]-d.pmin[a])+d.pmin[a]}
      for(let k=0;k<4;k++){jw[i*4+k]=pk[o+6+k];ww[i*4+k]=pk[o+10+k]/255}lum[i]=pk[o+14]/255}
    const c={S,F:d.F,J:d.J,dur:d.dur,M,pos,jw,ww,lum,out:new Float32Array(S*3),cur:new Float32Array(d.J*12),ctr:null};
    skin(c,0);let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let i=0;i<S;i++)for(let a=0;a<3;a++){const v=c.out[i*3+a];if(v<lo[a])lo[a]=v;if(v>hi[a])hi[a]=v}
    c.ctr=lo.map((v,a)=>(v+hi[a])/2);return CACHE[name]=c}
  function skin(c,ph){const F=c.F,J=c.J,f=((ph%1)+1)%1*F,f0=Math.floor(f)%F,f1=(f0+1)%F,u=f-Math.floor(f),M=c.M,cur=c.cur;
    for(let i=0,a=f0*J*12,b=f1*J*12;i<J*12;i++)cur[i]=M[a+i]*(1-u)+M[b+i]*u;
    const P=c.pos,jw=c.jw,ww=c.ww,o=c.out;
    for(let i=0;i<c.S;i++){const x=P[i*3],y=P[i*3+1],z=P[i*3+2];let X=0,Y=0,Z=0;
      for(let k=0;k<4;k++){const w=ww[i*4+k];if(!w)continue;const m=jw[i*4+k]*12;
        X+=w*(cur[m]*x+cur[m+1]*y+cur[m+2]*z+cur[m+3]);Y+=w*(cur[m+4]*x+cur[m+5]*y+cur[m+6]*z+cur[m+7]);Z+=w*(cur[m+8]*x+cur[m+9]*y+cur[m+10]*z+cur[m+11])}
      o[i*3]=X;o[i*3+1]=Y;o[i*3+2]=Z}}
  /* 造型：N 個粒子對應到 S 個模型表面取樣點（重複者加微小固定偏移），亮度＝模型貼圖（深色背、白腹） */
  function animShape(name,N,len,fallback){const c=decode(name);if(!c)return fallback(N);
    const out=new Float32Array(N*4),idx=new Uint32Array(N),jit=new Float32Array(N*3);let s=97;const r=()=>(s=(s*16807)%2147483647)/2147483647;
    for(let k=0;k<N;k++){const i=k<c.S?k:Math.floor(r()*c.S);idx[k]=i;const rad=k<c.S?0:.011*Math.cbrt(r());const th=r()*6.283,ph=Math.acos(2*r()-1);
      jit[k*3]=rad*Math.sin(ph)*Math.cos(th);jit[k*3+1]=rad*Math.sin(ph)*Math.sin(th);jit[k*3+2]=rad*Math.cos(ph);out[k*4+3]=Math.min(.93,.3+.63*Math.pow(c.lum[i],1.15))}
    out.anim={c,idx,jit,len,ph:-1};animPose(out,0);return out}
  /* 依時間擺出姿勢；回傳 true 表示內容有變，需重新上傳 */
  function animPose(arr,t,rate){const A=arr&&arr.anim;if(!A)return false;const ph=t*(rate||1)/A.c.dur;if(Math.abs(ph-A.ph)<1e-4)return false;A.ph=ph;
    const c=A.c;skin(c,ph);const o=c.out,ctr=c.ctr,L=A.len,idx=A.idx,j=A.jit,N=idx.length;
    for(let k=0;k<N;k++){const i=idx[k]*3;arr[k*4]=(o[i]-ctr[0]+j[k*3])*L;arr[k*4+1]=(o[i+1]-ctr[1]+j[k*3+1])*L;arr[k*4+2]=(o[i+2]-ctr[2]+j[k*3+2])*L}
    return true}
  window.ANIM={animShape,animPose};
  if(window.SHAPES){const fb=SHAPES.shark||SHAPES.whale;SHAPES.shark=N=>animShape("shark",N,10,fb)}
})();
