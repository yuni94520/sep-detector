/* ======== 網址連動（外掛，可拔除）========
   讓別的頁面「只靠網址」切換這裡的分頁與步驟，不用 JavaScript 跨頁操作：
     ocean.html#mode=net&step=1          撒網 vs 燈塔 第 2 步
     ocean.html#mode=saturn&phase=3      土星錨點 Phase 3
     ocean.html#mode=vortex&year=2020    池子漩渦
     ocean.html#mode=eco&step=0          經濟效益 第 1 步
     加 &speed=1 用 1× 速度（等同按面板的速度鈕；預設 2×）。
     加 &hud=0 只把操作面板淡出（版面與魚的位置不變；#prov 的示意註記保留），&hud=1 恢復。
   網址沒有 # 參數時完全不做事；拿掉 ocean.html 裡這一行 <script>，頁面照常運作。
   一律經由 setMode／setPhase／setYear／netStart／ecoStart 改狀態，不直接指定全域變數。 */
window.LINK_OK=true;
function linkApply(){
  const q=new URLSearchParams(location.hash.slice(1));if(![...q.keys()].length)return;
  const m=q.get('mode');if(m&&["ocean","vortex","saturn","net","eco"].includes(m)&&m!==mode)setMode(m);
  const ph=q.get('phase'),st=q.get('step'),y=q.get('year');
  if(ph!==null&&mode==="saturn"){const i=+ph;if(i>=0&&i<PHASES.length&&i!==phase)setPhase(i)}
  if(st!==null&&mode==="net"){const i=+st;if(i>=0&&i<NET_STEPS.length&&i!==NET.step)netStart(i)}
  if(st!==null&&mode==="eco"){const i=+st;if(i>=0&&i<ECO_STEPS.length&&i!==ECO.step)ecoStart(i)}
  if(y!==null&&(mode==="vortex"||mode==="ocean")){const v=+y;if(v>=+document.getElementById('yr').min&&v<=+document.getElementById('yr').max&&v!==year)setYear(v)}
  const sp=q.get('speed');if(sp!==null){const b=document.querySelector('#speeds button[data-s="'+(+sp)+'"]');if(b&&b.getAttribute('aria-pressed')!=='true')b.click()}
  if(q.has('hud'))document.body.classList.toggle('linkClean',q.get('hud')==="0");
}
addEventListener('hashchange',linkApply);linkApply();
