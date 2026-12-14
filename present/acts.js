/* ======== 九幕時間軸（全部的「腳本資料」都在這裡）========
   時間單位 T：1 單位 ＝ 捲動 100vh。每幕用「幕內時間」撰寫，載入時換算成全域 T。
   數字一律沿用 demo/data/constants.js（H_PER、H_YEAR、AI_H、P、REC、PHASES），或使用者提供的競賽數字；不在此另造數據。
   WATER：水面在 y=0；鏡頭 y<0 即在水下。 */
(function(){
"use strict";
const fmt=n=>n.toLocaleString('en-US');
/* ---- 可由講者在正式發表前調整的設定 ---- */
const CFG=window.PRESENT_CFG=Object.assign({
  metricsConfirmed:false,   // 第七幕指標：以完整版報告與原始驗證紀錄核對後改成 true，畫面上的「待核對」標記才會消失
  appeal:"規劃中",           // 第八幕：申訴機制的狀態（「已建立」或「規劃中」）
  doubt:"規劃中",            // 第八幕：疑義處理機制的狀態
  injunctionDate:"2026 年 1 月 22 日"  // 第一幕：德國法院禁制令日期（使用者提供）
},window.PRESENT_CFG||{});

/* 第八幕：鯨鯊前方的高通專利，以及帶入檢測工具的內容。請求項為 Google Patents 公告本原文；章節為候選對應（分數由工具計算）。
   換專利只改這裡；pn 必須是 QREC 裡的高通家族。 */
const DEMO=window.PRESENT_DEMO=Object.assign({
  pn:"US9237356B2", title:"Reference picture list construction for video coding", prio:"2011-09-23",
  cn:"Claim 1", ch:["8.3.2","8.3.4"], chShow:"§8.3.2 參考圖片集解碼、§8.3.4 參考圖片清單建構",
  claim:"1. A method for coding video data, the method comprising: coding information indicative of reference pictures that belong to a reference picture set, wherein the reference picture set identifies the reference pictures that can potentially be used for inter-predicting a current picture and can potentially be used for inter-predicting one or more pictures following the current picture in decoding order; constructing a plurality of reference picture subsets that each identifies zero or more of the reference pictures of the reference picture set, wherein the plurality of reference picture subsets includes: a first reference picture subset that identifies short-term reference pictures that are prior to the current picture in decoding order and prior to the current picture in output order and that can potentially be used for inter-predicting the current picture and one or more of the one or more pictures following the current picture in decoding order, and excludes short-term reference pictures that are prior to the current picture in output order, that cannot be used for inter-predicting the current picture, and that can be used for inter-predicting one or more pictures following the current picture in decoding order; a second reference picture subset that identifies short-term reference pictures that are prior to the current picture in decoding order and subsequent to the current picture in output order and that can potentially be used for inter-predicting the current picture and one or more of the one or more pictures following the current picture in decoding order, and excludes short-term reference pictures that are subsequent to the current picture in output order, that cannot be used for inter-predicting the current picture, and that can be used for inter-predicting one or more pictures following the current picture in decoding order; and a third reference picture subset that identifies long-term reference pictures that are prior to the current picture in decoding order and that can potentially be used for inter-predicting the current picture and one or more of the one or more pictures following the current picture in decoding order, and excludes long-term reference pictures that are prior to the current picture in decoding order, that cannot be used for inter-predicting the current picture, and that can be used inter-predicting one or more pictures following the current picture in decoding order; adding reference pictures from the first reference picture subset of the plurality of reference picture subsets, followed by reference pictures from the second reference picture subset of the plurality of reference picture subsets, and followed by reference pictures from the third reference picture subset of the plurality of reference picture subsets into a reference picture list as long as a number of reference picture list entries is not greater than a maximum number of allowable reference picture list entries; and coding the current picture based on the reference picture list."
},window.PRESENT_DEMO||{});
const TOOL_HASH="pn="+encodeURIComponent(DEMO.pn)+"&cn="+encodeURIComponent(DEMO.cn)+"&ch="+DEMO.ch.join(",")+"&claim="+encodeURIComponent(DEMO.claim);

/* 由 constants.js 取得（唯一來源）；若未載入則用報告數字並標示 */
const C=typeof H_PER!=="undefined"?{H_PER,H_YEAR,AI_H,P,REC}:{H_PER:.5,H_YEAR:2102.4,AI_H:72,P:.88,REC:.56};
const POOL=13506,MAN_H=POOL*C.H_PER,MAN_P=MAN_H/C.H_YEAR;

const ACTS=[
 {id:1,name:"看不見的風險",sec:55,len:6, beats:[0,1.45,2.75,3.6,4.55]},
 {id:2,name:"資料的沉澱",sec:45,len:5, beats:[.35,1.9,2.7,3.4,4.1]},
 {id:3,name:"人工的極限",sec:55,len:5, beats:[.55,1.25,2.05,2.95,3.75]},
 {id:4,name:"撒網的瓶頸",sec:60,len:6, beats:[.6,1.55,2.55,3.6,4.55,5.4]},
 {id:5,name:"土星錨點",sec:85,len:6, beats:[.55,1.95,3.1,4.4]},
 {id:6,name:"從無到有",sec:65,len:5, beats:[.25,1.55,2.4,3.25]},
 {id:7,name:"數字背後的證據",sec:65,len:5.5, beats:[.75,1.5,2.25,3,3.75,4.5]},
 {id:8,name:"由人判斷",sec:80,len:6.5, beats:[.4,1.55,2.75,3.6,4.35,5.45]},
 {id:9,name:"公共價值",sec:60,len:5.5, beats:[.6,1.55,2.3,3.95,4.85]}];
/* 節奏：SLOW 把每一幕的捲動距離與所有轉場一起拉長（1＝原速，1.6＝慢 60%，動物停留更久）。只改這一個數字即可整體調速 */
const SLOW=window.PRESENT_SLOW||1.6;
ACTS.forEach(a=>{a.len*=SLOW;a.beats=a.beats.map(b=>b*SLOW)});
let acc=0;ACTS.forEach(a=>{a.start=acc;acc+=a.len});const TOTAL=acc;
const G=(act,t)=>ACTS[act-1].start+t*SLOW;

/* ---- 粒子造型時間軸：t0＝成形、t1＝開始離開；兩鍵之間是變形 ----
   kind：0 靜止 1 鯨 2 水母 3 蝠魟 4 海龜 5 魚群 6 沉積層 7 資料雲 8 鮟鱇 9 拖網 10 筆電 11 鸚鵡螺 12 海雪 */
const X=(p,ry=0,s=1,rz=0,rx=0)=>({p,ry,rz,rx,s});
const SHAPE_KEYS=[
 {s:"laptop",k:10,t0:G(1,0),t1:G(1,1.2),a:X([1.8,1.5,0],-.08,.88,0,0),b:X([1.8,1.3,0],-.12,.86,0,0)},
 {s:"humpback",k:17,t0:G(1,2.55),t1:G(2,.45),a:X([-1.5,-10.2,-4],-.2,1.3,0,0),b:X([0,-19.5,-6],-.3,1.3,0,0)},   /* 座頭鯨一路往下潛，跟著進入第二幕後才散成海雪 */
 {s:"snow",k:12,t0:G(2,1.2),t1:G(2,1.35),a:X([0,-20.5,-5],0,1),b:X([0,-21,-5],0,1)},
 {s:"strata",k:6,t0:G(2,1.85),t1:G(2,4.45),a:X([0,-24,0],.2,1),b:X([0,-24,0],.9,1)},
 /* 第三幕：粒子隱去，換成原始「四大洋全景」；第四幕的魚群與拖網疊在變暗的原始畫面上 */
 {s:"school",k:5,t0:G(4,.8),t1:G(4,2.15),a:X([0,-100,-2],0,1),b:X([0,-100,-2],.6,1)},
 {s:"net",k:9,t0:G(4,2.85),t1:G(4,3.35),a:X([1.5,-99.5,-3],-.55,1.1),b:X([1.0,-99.5,-1],-.55,1.25)},
 {s:"nautilus",k:11,t0:G(5,.7),t1:G(5,1.3),a:X([4.6,-100,0],-.5,1.35,0,.55),b:X([4.6,-100,0],-.35,1.42,0,.55)},
 {s:"snow",k:12,t0:G(5,2.0),t1:G(6,4.0),a:X([0,-100,0],0,2.6),b:X([0,-100,0],0,2.6)},
 {s:"snow",k:12,t0:G(6,4.2),t1:G(6,4.55),a:X([-5,-11,-4],0,.9),b:X([-5,-10,-4],0,.9)},
 {s:"shark",k:16,t0:G(7,.7),t1:G(7,5.0),a:X([-11.4,-7.2,-2],0,.62,0,0),b:X([-11.4,-7.2,-2],0,.62,0,0)},   /* 鯊魚：真實 3D 模型的游動動畫（anim.js），沿環路慢速巡游 */
 {s:"cloud",k:7,t0:G(8,1.25),t1:G(8,1.95),a:X([0,-36,-4],0,1),b:X([0,-36,-4],.25,1)},
 {s:"whaleLight",k:13,t0:G(8,2.85),t1:G(8,4.75),a:X([-1.5,-35.6,-1],0,.82),b:X([-1.0,-35.4,-1],0,.82)},
 {s:"dolphinV",k:18,t0:G(9,.75),t1:G(9,3.15),a:X([-.6,-16.5,-3],0,.9,1.42,0),b:X([2.6,-6.4,-5],0,.9,1.5,0)},   /* 海豚：影片動作，從下方仰看，頭朝上往水面游 */
 {s:"snow",k:12,t0:G(9,3.9),t1:G(9,9),a:X([0,-6,-6],0,1.3),b:X([0,-6,-6],0,1.3)}];

/* ---- 鏡頭：[T, pos, look, fov, 切場] ；第 5 欄 true＝此鍵前後是切場（畫面被原始動畫蓋住），切線為 0 ---- */
const CAM=[
 [G(1,0),[0,3.4,15.5],[0,2.0,0],36],
 [G(1,1.1),[0,3.0,12.5],[0,1.5,0],36],
 [G(1,1.85),[0,1.2,13.5],[0,-1.8,0],40],
 [G(1,2.35),[0,-1.6,17],[-.5,-7,0],44],
 [G(1,3.4),[0,-7.6,21],[0,-10.4,-5],44],
 [G(1,5.4),[1,-11.5,21],[.5,-14,-6],44],
 [G(2,.45),[0,-16.5,22],[0,-19.5,-6],44],
 [G(2,1.0),[0,-17,21],[0,-20,-2],42],
 [G(2,2.2),[3,-20.5,18],[1.4,-24,0],40],
 [G(2,4.0),[-3,-16.5,19],[1.0,-24.4,0],40],
 [G(2,4.6),[-1,-20.5,10],[0,-24.2,0],44,true],
 [G(3,4.4),[0,-94.5,23],[0,-100,0],44,true],
 [G(4,.9),[0,-94.5,23],[0,-100,0],44],
 [G(4,2.1),[2,-96.5,19],[0,-100,-2],42],
 [G(4,2.95),[-1,-98,13],[-1,-99.6,-3],44],
 [G(4,3.5),[-5.5,-99.4,1.5],[-9,-99.6,-4],60,true],
 [G(5,0),[0,-96,22],[0,-100,0],40,true],
 [G(6,3.9),[0,-96,22],[0,-100,0],40,true],
 [G(6,4.6),[0,-4.5,19],[-2,-6.5,0],42,true],
 [G(7,.8),[0,-5.6,17.5],[-1.4,-7.8,0],40],
 [G(7,5.0),[1,-5.2,16.5],[-1.6,-7.6,0],40],
 [G(8,1.2),[0,-30,30],[0,-36,-4],46],
 [G(8,2.2),[2,-28.5,25],[-1,-35.5,-1.5],46],
 [G(8,3.4),[2.5,-30,20],[-1,-35.4,-1.5],42],
 [G(8,4.5),[2.5,-31,16.5],[-1,-35.2,-1.5],40,true],
 [G(9,.3),[-1,-14.5,14],[-1.5,-16,-3],44,true],
 [G(9,2.9),[1.5,-4.6,13.5],[1.2,-6,-5],44],
 [G(9,3.75),[0,1.6,15],[0,.7,-6],38],
 [G(9,5.5),[0,2.6,15],[0,1.9,-10],36]];

/* ---- 數值軌：[T, 值]；值可為數字或陣列，相鄰兩鍵平滑插值 ---- */
const PAL={ // 粒子色：A 本體、B 亮部、C 點綴金；occ 1＝不透明疊色（亮場景）、0＝發光加色（深海）
 surface:{a:[.05,.24,.22],b:[.16,.50,.46],c:[.80,.62,.30],occ:1,size:.062,fogK:.01,al:.55,shade:.6},
 shallow:{a:[.30,.62,.60],b:[.88,1,.97],c:[.95,.80,.48],occ:.45,size:.062,fogK:.012,al:.55,shade:1},
 deep:{a:[.16,.52,.48],b:[.84,1,.94],c:[1,.80,.46],occ:0,size:.058,fogK:.016,al:.5,shade:1},
 abyss:{a:[.10,.38,.35],b:[.80,1,.93],c:[1,.82,.5],occ:0,size:.058,fogK:.012,al:.5,shade:1},
 overlay:{a:[.30,.78,.72],b:[.88,1,.96],c:[1,.84,.55],occ:1,size:.062,fogK:.003,al:.62,shade:1},
 gold:{a:[.62,.48,.26],b:[1,.90,.66],c:[1,.86,.55],occ:1,size:.07,fogK:.002,al:.75,shade:1},
 lab:{a:[.07,.30,.28],b:[.86,.99,.96],c:[.9,.72,.4],occ:.82,size:.07,fogK:.006,al:.8,shade:.8}};
const PALT=[[G(1,0),"surface"],[G(1,1.9),"surface"],[G(1,2.6),"shallow"],[G(1,4.8),"deep"],[G(2,4.6),"deep"],[G(3,4.4),"overlay"],[G(4,3.4),"overlay"],[G(5,.2),"gold"],[G(6,4.2),"gold"],[G(6,4.8),"lab"],[G(7,5.0),"lab"],[G(8,1.0),"abyss"],[G(8,5.6),"abyss"],[G(9,.3),"lab"],[G(9,2.9),"lab"],[G(9,3.8),"surface"]];
const TR={
 ptAlpha:[[G(1,0),1],[G(2,4.55),1],[G(3,.05),0],[G(3,4.5),0],[G(4,.35),1],[G(4,3.15),1],[G(4,3.5),0],[G(5,.15),0],[G(5,.55),1],[G(5,1.45),1],[G(5,1.95),0],[G(6,4.2),0],[G(6,4.6),1],[G(8,4.6),1],[G(8,5.0),0],[G(9,.0),0],[G(9,.45),1],[G(9,3.55),1],[G(9,4.1),.0]],
 bgAlpha:[[G(1,0),1],[G(2,4.45),1],[G(3,.05),0],[G(6,4.05),0],[G(6,4.25),1],[G(8,4.6),1],[G(8,5.05),0],[G(8,6.45),0],[G(9,0),1]],
 iris:[[G(2,4.45),0],[G(3,.05),1.05],[G(6,4.05),1.05],[G(6,4.6),0],[G(8,4.55),0],[G(8,5.05),1.05],[G(8,6.4),1.05],[G(9,0),1.05],[G(9,.4),0]],
 turb:[[G(1,0),1]],
 swimPitch:[[G(1,2.6),-.06],[G(1,5.2),-.22],[G(2,.4),-.42],[G(2,1.2),0]],   /* 往下潛：頭朝下的角度（與游向無關，轉身後仍是頭朝下） */
 swimV:[[G(1,0),2.4],[G(2,1),2.4],[G(7,0),1.7],[G(7,5.2),1.7],[G(8,0),.9]],   /* 游動速度（物件單位／秒）：座頭鯨要一直看得出在前進 */
 swimA:[[G(1,0),6],[G(2,1),6],[G(7,0),3.4],[G(7,5.2),3.4],[G(8,0),2],[G(9,0),2]],   /* 每幕動物的游動範圍（物件單位） */
 swimLoop:[[G(1,0),1],[G(7,5.2),1],[G(8,0),0]],   /* 1＝真的在畫面中來回游（鯨、鯊魚）；0＝原地巡游（鯨鯊要讓專利號保持可讀、海豚往上游） */
 spot:[[G(8,3.45),0],[G(8,3.9),1],[G(8,4.6),1],[G(8,4.9),0]],
 dof:[[G(1,0),.6],[G(2,4.5),.6],[G(3,4.4),.15],[G(6,4.2),.15],[G(6,4.7),.6]],
 amb:[[G(1,0),1],[G(2,4.45),1],[G(3,.05),0],[G(6,4.2),0],[G(6,4.6),1],[G(8,4.6),1],[G(8,4.9),0],[G(9,0),0],[G(9,.4),1]],
 frameDim:[[G(3,4.45),0],[G(4,.3),.68],[G(4,2.9),.68],[G(4,3.5),0],[G(4,5.9),0],[G(5,.25),.7],[G(5,1.35),.7],[G(5,1.95),0],[G(6,4.0),0],[G(6,4.6),1]]};
/* iris 圓心（螢幕比例）；"orb" 表示跟隨鯨前方的金色光點 */
const IRIS_C=[[G(2,0),[.5,.5]],[G(6,0),[.5,.5]],[G(8,0),"orb"],[G(9,0),[.5,.5]]];

/* ---- 底下的 iframe：ocean＝原始魚群動畫、tool＝原始檢測工具。網址參數由 demo/js/link.js 解讀 ---- */
const FRAMES=[{id:"ocean",src:"demo/ocean.html",from:G(2,4.4),to:G(6,4.6),preload:G(1,3)},{id:"tool",src:"tool.html",from:G(8,4.5),to:G(9,.45),preload:G(7,0)}];
const Y0=2003,Y1=typeof OC_NOW!=="undefined"?OC_NOW:2026;   // 第三幕：年份隨捲動前進，停在今年（不進入「推演」年份）
const HASH=[[G(1,0),`mode=ocean&year=${Y0}&speed=1&hud=0`]];
for(let y=Y0+1;y<=Y1;y++)HASH.push([G(3,.35+(y-Y0)/(Y1-Y0)*3.75),`mode=ocean&year=${y}&speed=1&hud=0`]);
/* 檢測工具：先帶入專利號、請求項並勾好章節（觀眾看得到輸入），到下一步才執行檢測（run=1） */
const TOOLHASH=[[G(1,0),TOOL_HASH],[G(8,5.45),TOOL_HASH+"&run=1"]];
HASH.push([G(4,2.95),"mode=net&step=0&speed=1&hud=0"],[G(4,4.1),"mode=net&step=1&speed=1&hud=0"],[G(5,1.0),"mode=saturn&phase=2&speed=1&hud=0"],[G(5,2.6),"mode=saturn&phase=3&speed=1&hud=0"],[G(5,3.85),"mode=saturn&phase=4&speed=1&hud=0"],[G(6,0),"mode=vortex&year=2020&speed=1&hud=0"]);

/* ---- 文字層：每段有自己的版型（cls）與出現區間；anim 決定運動方式 ---- */
const TX=[
 {f:G(1,0),t:G(1,1.35),cls:"t-hero surfaceline",anim:"surface",html:`<p class="kick">SEP 必要性檢測系統 · 公務機關 AI 卓越應用競賽</p><h1>你看見的是一項產品，</h1>`},
 {f:G(1,1.35),t:G(1,2.45),cls:"t-hero surfaceline second",anim:"surface",html:`<h1><span class="dim">你看見的是一項產品，</span><br>我們看見的是背後的專利風險。</h1>`},
 {f:G(1,2.85),t:G(1,4.4),cls:"t-dossier",anim:"drift",html:`<p class="kick">${CFG.injunctionDate} · 德國</p><h2>德國法院對宏碁、華碩核發禁制令</h2><p>爭點是 HEVC 影像編碼的標準必要專利。部分個人電腦在德國暫停銷售。</p>`},
 {f:G(1,4.4),t:G(1,5.85),cls:"t-dossier right",anim:"drift",html:`<h2>風險不在產品上，<br>在水面下。</h2><p>權利人常只作「概括式宣告」——宣告持有標準必要專利，卻不列出是哪幾件。</p>`},
 {f:G(2,.2),t:G(2,1.7),cls:"t-colhead",anim:"sink",html:`<p class="kick">第二幕 · 資料的沉澱</p><h2>先把海水澄清。</h2><p>HEVC Advance 專利池：清洗與校準</p>`},
 {f:G(2,1.8),t:G(2,4.75),cls:"t-colnote",anim:"fade",html:`<p class="kick">HEVC Advance 專利池清洗 · 校準資料</p><p class="fine">環面積依筆數比例；粒子數量為示意。<br>此為專利池清洗流程，與高通候選家族的檢索流程分開。</p>`},
 {f:G(3,.15),t:G(3,1.2),cls:"t-num",anim:"count",html:`<p class="kick">第三幕 · 人工的極限 · AVC → HEVC → VVC</p><b data-n="${POOL}">${fmt(POOL)}</b><span>筆待初判（分析母數）</span>`},
 {f:G(3,1.2),t:G(3,2.0),cls:"t-num",anim:"count",html:`<b>${C.H_PER}<i> 小時</i></b><span>每筆人工初判（假設每件 0.5 小時）</span>`},
 {f:G(3,2.0),t:G(3,2.95),cls:"t-num",anim:"count",html:`<b data-n="${Math.round(MAN_H)}">${fmt(Math.round(MAN_H))}<i> 工時</i></b><span>${fmt(POOL)} 筆 × ${C.H_PER} 小時</span>`},
 {f:G(3,2.95),t:G(3,3.75),cls:"t-num",anim:"count",html:`<b>約 ${MAN_P.toFixed(1)}<i> 人</i></b><span>以一年全職工時換算（${fmt(C.H_YEAR)} 小時／年）</span>`},
 {f:G(3,3.75),t:G(3,4.75),cls:"t-num small",anim:"fade",html:`<p class="fine">系統候選篩選 ${C.AI_H} 小時，與人工初判工時的衡量範圍不同，兩者不直接相減比較。</p>`},
 {f:G(4,.35),t:G(4,2.2),cls:"t-bottom",anim:"slide",html:`<p class="kick">第四幕 · 撒網的瓶頸</p><h2>傳統檢索：一網下去，五千多筆。</h2><p>相關與不相關的混在一起。</p>`},
 {f:G(4,2.2),t:G(4,3.15),cls:"t-bottom",anim:"slide",html:`<h2>撈上來的，多半不是要找的魚。</h2>`},
 {f:G(4,4.6),t:G(4,5.95),cls:"t-chip",anim:"fade",html:`<b>約 1,300 件核心候選</b><span>語意比對收斂後，撞上搜尋平台期：技術語言與法律語言的鴻溝。</span>`},
 {f:G(5,.25),t:G(5,1.4),cls:"t-left5 gold",anim:"drift",html:`<p class="kick">第五幕</p><h1>土星錨點</h1><p>以 1,300 件核心為錨點，沿引用網路與標準提案人向外輻射。</p>`},
 {f:G(6,.4),t:G(6,2.3),cls:"t-counter",anim:"count",html:`<p class="kick">第六幕 · 從無到有</p><b class="big"><span data-from="0" data-to="3044">3,044</span></b><span>個候選專利家族（高通）——從沒有清單，到可以逐件查核。</span>`},
 {f:G(6,2.3),t:G(6,3.15),cls:"t-counter",anim:"fade",html:`<b class="big">251</b><span>筆被引用 51 次以上：列為優先查核對象。</span>`},
 {f:G(6,3.15),t:G(6,4.1),cls:"t-counter",anim:"fade",html:`<b class="mid">引用次數 ≠ 必要性</b><span>高通魚上的公告號是真實資料；三星與其他池內權利人的魚群為示意。</span>`},
 {f:G(7,.3),t:G(7,4.95),cls:"t-exhibit",anim:"exhibit",html:"@metrics"},
 {f:G(7,.7),t:G(7,4.95),cls:"t-credit",anim:"fade",html:`<p>鯊魚 3D 模型：“Animated Swimming Great White Shark Loop” · LasquetiSpice · CC BY 4.0</p>`},
 {f:G(8,.25),t:G(8,1.95),cls:"t-center",anim:"fade",html:`<p class="kick">第八幕 · 由人判斷</p><h2>在大量專利資料裡，<br>聚焦到一件真實專利。</h2>`},
 {f:G(8,2.9),t:G(8,3.95),cls:"t-side",anim:"drift",html:`<p class="kick">高通候選家族 · 一件真實專利</p><h2>${DEMO.pn}</h2><p>${DEMO.title}（最早優先權 ${DEMO.prio}）。接下來把專利號與請求項 1 直接帶入檢測工具，跳到候選對應章節 ${DEMO.chShow}。</p>`},
 {f:G(8,3.95),t:G(8,4.75),cls:"t-quote",anim:"fade",html:`<h1>AI 負責找，人負責判斷。</h1><p class="backtest">事後回測：Nokia 案件 EP2774375——以已知訴訟專利回頭檢驗，不是事前預測。</p><ul class="gov"><li>原文證據</li><li>人工覆核</li><li>資料來源</li><li>版本紀錄</li><li>偏誤防範</li><li>資安治理</li><li class="st">申訴機制：${CFG.appeal}</li><li class="st">疑義處理：${CFG.doubt}</li></ul>`},
 {f:G(9,.55),t:G(9,1.5),cls:"t-rise",anim:"rise",html:`<p class="kick">第九幕 · 公共價值</p><h2>已投入智慧局業務運作。</h2>`},
 {f:G(9,1.5),t:G(9,2.25),cls:"t-rise",anim:"rise",html:`<h2>審查官自主開發，零委外預算。</h2>`},
 {f:G(9,2.25),t:G(9,3.1),cls:"t-rise",anim:"rise",html:`<h2><span class="plan">規劃中</span>VVC、5G 與跨機關模組移轉。</h2>`},
 {f:G(9,3.75),t:G(9,99),cls:"t-final",anim:"surface",html:`<h1>在下一次風險到來之前，<br>讓臺灣產業先看見風險。</h1><a class="demo" href="index.html#tool" id="toDemo">進入系統 Demo<span>→</span></a>`}];

const METRICS=[
 [`${C.AI_H}`,"小時","系統候選篩選時間","與人工初判工時衡量範圍不同"],
 ["89.2","%","公開清單回測辨識率","不等於法律上的必要性認定"],
 [`${Math.round(C.P*100)}`,"%","黃金集驗證高通名單：八維度評分精確率","不等於高通 3,044 個候選家族的真實必要率"],
 ["85.5","%","F1（同一黃金集）","與精確率同一驗證集"],
 [`約 ${Math.round(C.REC*100)}`,"%","三星公告名單重現率","保留驗證的公開清單找回程度，與上列分開陳述"]];

/* ---- 3D 錨定標籤（跟著物體在空間中移動） ---- */
const LABELS=[];
SHAPE_INFO.STRATA.forEach((n,i)=>{const names=["原始專利號（2026/03/26）","去重＋專利組織歸併（65 國）","前 20 大國家（85.4%）","排除 EPO 會員國、修正案號","DI 申請編號（分析母數）"];
  LABELS.push({f:G(2,1.75+i*.42),t:G(2,4.6),key:"strata",world:true,pt:[SHAPE_INFO.STRATA_R[i]+.35,SHAPE_INFO.STRATA_Y[i],0],html:`<b>${fmt(n)}</b><span>${names[i]}</span>`,cls:"lb-strata"})});
LABELS.push({f:G(8,3.95),t:G(8,4.55),key:"whaleLight",swim:true,pt:SHAPE_INFO.ORB,html:`<b>高通候選家族</b>`,cls:"lb-esca"});

/* ---- 講稿（只出現在講者視窗，不上投影） ---- */
const NOTES=[
 "開場停在水面上。先講：評審看到的是一台筆電、一項產品。往下捲，產品沉入水中變成一頭鯨——那是看不見的專利風險。再帶出德國法院對宏碁、華碩的禁制令：語氣克制，只陳述事實。最後點題：權利人常只作概括式宣告，產業不知道風險在哪幾件專利上。",
 "這一幕講資料怎麼清乾淨。五層由上往下：43,095 → 20,267 → 17,316 → 13,525 → 13,506。強調這是 HEVC Advance 專利池的清洗與校準，跟後面高通候選家族的檢索是兩條不同的流程。環面積依筆數比例，粒子數只是示意。",
 "沉積層打開，進入原始「四大洋全景」：往下捲，年份從 2003 走到今年，H.264／AVC → HEVC → VVC 的專利洋流一路擴張。邊看邊講人工負擔：13,506 筆，假設每件 0.5 小時，等於 6,753 工時，以一年全職工時換算約 3.2 人。避免講「人年」。最後補一句：系統候選篩選是 72 小時，衡量範圍不同，不要直接相減。",
 "魚群被拖網撈起，混著大量灰色雜訊——這就是傳統檢索。進入原始「撒網 vs 燈塔」動畫：第一步大網五千多筆，第二步語意比對收斂到約 1,300 件核心候選，但卡在平台期。讓評審感受到「再怎麼調網眼也下不去」。",
 "全場高潮。金色鸚鵡螺展開成土星環儀。Phase 2：約 1,300 件高純度核心；Phase 3：以核心為錨點，沿引用網路（B）與標準提案人（A）向外輻射，7 個 Unit 合計 4,407；Phase 4：去重後 3,044。可按 ] 或 → 逐階推進，讓原始字幕與鏡頭說話。",
 "同一批魚由土星變形為池子漩渦。揭曉：從 0 到 3,044 個候選專利家族；其中 251 筆被引 51 次以上，列為優先查核。務必說：引用次數不代表必要性。可按 I 讓評審滑鼠指到魚上看真實公告號。三星等池內魚群為示意。",
 "回到明亮的水面下，像科學展覽。逐一講指標並同時講清楚它「不是」什麼：89.2% 是公開清單回測辨識率，不是法律上的必要性；88% 是黃金集八維度評分精確率，不是 3,044 件的真實必要率；三星約 56% 要分開講。（正式上台前確認已依完整版報告核對。）",
 "資料雲收斂成一條鯨鯊，牠前方游著一個高通專利號 US9237356B2（參考圖片清單建構），是 3,044 個候選家族之一。光點打開後，檢測工具已自動帶入專利號與請求項 1 原文，勾選候選對應章節 §8.3.2／§8.3.4 並跑出八維度分數，可現場改請求項重跑。帶出「AI 負責找，人負責判斷」，以及原文證據、人工覆核、資料來源、版本紀錄、偏誤防範、資安治理；Nokia 案件 EP2774375 是事後回測，不是事前預測。申訴與疑義處理請依實際狀態說明已建立或規劃中。",
 "海豚往水面上升：已投入業務運作、審查官自主開發、零委外預算；VVC、5G、跨機關移轉是規劃。鏡頭破水而出，收在「在下一次風險到來之前，讓臺灣產業先看見風險。」按 Enter 進入系統 Demo。"];

window.PRESENT={DEMO,TOOLHASH,ACTS,TOTAL,SHAPE_KEYS,CAM,PAL,PALT,TR,IRIS_C,FRAMES,HASH,TX,METRICS,LABELS,NOTES,CFG,G,fmt};
})();
