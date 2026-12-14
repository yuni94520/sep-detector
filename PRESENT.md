# 競賽發表頁 present.html 操作與部署說明

`present.html` 是給「公務機關 AI 卓越應用競賽」用的獨立展示入口：粒子組成的海洋生物帶出九幕敘事，第三至六幕無縫接進原始魚群動畫（四大洋全景 AVC→HEVC→VVC，年份隨捲動前進 → 撒網 vs 燈塔 → 土星錨點 → 池子漩渦），第八幕接進原始 SEP 必要性檢測工具。原本的 `index.html`、`tool.html`、`demo/ocean.html` 都照舊可用，畫面不變。

## 檔案

| 檔案 | 內容 |
|---|---|
| `present.html` | 發表頁骨架（載入順序：`demo/data/constants.js` → `present/*.js`） |
| `present/shapes.js` | 粒子造型：座頭鯨（第一幕）、筆電、鯨鯊與高通專利號（第八幕）、海豚（第九幕）由圖片轉成；沉積層、魚群、拖網、鸚鵡螺、資料雲、海雪為程式生成。鯨與鯊魚真的在畫面中來回游；鯨鯊、海豚原地巡游、水往後流 |
| `present/anim.js` | 真實動作粒子（外掛，`window.ANIM_OK`）：第一幕座頭鯨的身體動作來自游泳影片逐格追蹤，第七幕鯊魚來自 3D 模型的骨架動畫；每幀在 CPU 算出位置後寫回粒子。拿掉這行 `<script>` 時退回靜態造型 |
| `present/assets/anim_shark.js` | 鯊魚模型烘焙出的表面取樣點與 48 格骨架動畫（由 `tools/present_anim.py` 產生，勿手改） |
| `present/assets/anim_dolphin.js` | 第九幕海豚影片（Gemini Veo 生成，從下方仰看、頭朝上，第 12–118 格）追蹤出的粒子軌跡（`ROT=cw python3 tools/present_video.py …` 產生，勿手改） |
| `present/assets/anim_whaleshark.js` | 第八幕鯨鯊影片（Gemini Veo 生成，第 24–185 格＝兩次擺尾）追蹤出的粒子軌跡；前方專利號粒子不動，頭部高度自動對齊專利號（勿手改） |
| `present/assets/anim_humpback.js` | 座頭鯨影片（Gemini Veo 生成，第 24–105 格＝一個擺尾週期）追蹤出的粒子軌跡，以主成分壓縮（由 `tools/present_video.py` 產生，勿手改） |
| `present/assets/shapes.js` | 動物圖片轉成的亮度與厚度資料（由 `tools/present_shapes.py` 產生，勿手改） |
| `present/gl.js` | WebGL 繪製：水面與水下光線（反射、折射、Snell 窗、光束）、粒子變形、海雪與氣泡 |
| `present/acts.js` | **九幕腳本**：時間軸、鏡頭、文字、講稿、可調設定 `PRESENT_CFG` |
| `present/app.js` | 捲動、發表模式按鍵、iframe 接手、講者視窗同步 |
| `present/present.css` | 版面與字體 |
| `present/notes.html` | 講者視窗（只給講者看） |
| `demo/js/link.js` | 原始動畫的網址連動外掛：`ocean.html#mode=saturn&phase=3&hud=0`。沒有 # 參數時不做事 |

不用 Three.js、GSAP 或任何 npm 套件；唯一外部資源是 Google Fonts（連不上時自動改用系統字型）。

## 操作

**自由捲動模式**（預設）：滾輪或觸控往下捲，倒捲會回到先前狀態。

**正式發表模式**：按 `M`，或用 `present.html?present` 開啟。

| 按鍵 | 功能 |
|---|---|
| `→`／空白鍵／`PageDown` | 下一步（簡報筆的翻頁鍵也可以） |
| `←`／`PageUp` | 上一步 |
| `1`–`9` | 跳到第幾幕 |
| `[`／`]` | 在原始動畫內前後切換階段（土星 Phase、撒網步驟、漩渦年份） |
| `F` | 全螢幕 |
| `B` 或 `.` | 黑幕 |
| `N` | 開講者視窗（拖到筆電螢幕；有逐幕講稿、單幕／總計時、原始動畫階段按鈕） |
| `P` | 暫停（環境動畫與計時） |
| `H` | 顯示／隱藏原始動畫的操作面板 |
| `I` | 讓滑鼠直接操作原始動畫或工具（例如指到高通魚看公告號）；再按 `I` 或點右下角回到敘事 |
| `L` | 低效能模式（粒子減少、解析度降低）；電腦太慢時會自動切換 |
| `Enter` | 最後一幕時進入系統 Demo（`index.html#tool`） |

網址參數：`?act=5` 從第五幕開始、`?lite` 低效能、`?calm` 減少動態（系統設定「減少動態效果」時自動啟用）、`?hq` 不自動降級。

九幕合計 9 分 30 秒（55＋45＋55＋60＋85＋65＋65＋80＋60 秒），講者視窗以 10 分鐘為上限計時，超時變色。

## 換動物圖片

把黑底、頭朝右的圖放進同一個資料夾（檔名 `whale.jpg`、`jelly.png`…；若有 Gemini 深度圖就命名為 `whale_depth.png`），執行：

```
python3 tools/present_shapes.py 圖片資料夾
```

會重新產生 `present/assets/shapes.js`。每隻動物的長度與厚度在 `present/shapes.js` 的 `IMGOPT`，游動參數在 `present/gl.js` 的 `motion()`。

## 第八幕帶入檢測工具的專利

鯨鯊前方的專利號與帶入工具的內容在 `present/acts.js` 的 `PRESENT_DEMO`（專利號、請求項原文、候選章節）。目前是高通 US9237356B2 請求項 1、§8.3.2／§8.3.4。工具出現時先顯示已帶入的內容，按下一步才執行檢測（工具會照常把這次結果記進本機的歷史與判斷資料庫）。

## 上台前要確認的設定（`present/acts.js` 最上方 `PRESENT_CFG`）

- `metricsConfirmed`：第七幕的 72 小時、89.2%、88%、F1 85.5%、約 56% 以完整版報告與原始驗證紀錄核對後改成 `true`，畫面上的「待核對」標記才會消失。
- `appeal`、`doubt`：第八幕申訴機制、疑義處理機制的狀態，填「已建立」或「規劃中」。
- `injunctionDate`：第一幕的禁制令日期。

## 部署

**GitHub Pages**：推送後網址為 `https://yuni94520.github.io/sep-detector/present.html`。依 AGENTS.md：`git push origin main main:ocean-shallows-ui`。

**離線展示**：把整個資料夾複製到展示電腦。

- Windows：雙擊 `離線展示-Windows.bat`（用 Windows 內建的 PowerShell 開本機伺服器，不需安裝任何東西）。
- Mac：雙擊 `離線展示-Mac.command`（第一次若被擋，右鍵 → 打開）。
- 也可以直接雙擊 `present.html`，但檢測工具讀資料檔與講者視窗同步需要本機伺服器，正式場合請用上面的啟動檔。

## 視覺與資料原則

- 粒子數量都是示意；第二幕沉積層的「環面積」依筆數比例。
- 原始動畫不重畫、不複製：發表頁只是把同一個 `demo/ocean.html` 放在粒子畫布下方，以網址 # 參數切換分頁與階段。
- 全頁只有一個 WebGL 畫布、一個原始動畫 iframe、一個工具 iframe，捲動不會重複建立。

## 鯊魚模型（第七幕）

身體動作來自 3D 模型 “Animated Swimming Great White Shark Loop”，作者 LasquetiSpice（https://sketchfab.com/LasquetiSpice），授權 CC BY 4.0（可商用、須署名）。頁面第七幕左下角已有署名，請勿移除。

換模型或重新烘焙：

```
npx @gltf-transform/cli dequantize 模型.glb 模型_dq.glb      # 模型有 meshopt 壓縮時先解開
python3 tools/present_anim.py 模型_dq.glb shark Swimming 32000 48 "署名文字"
```

參數依序為：模型檔、名稱、動畫名稱、取樣點數、每圈格數。需要 `pip install pygltflib pillow numpy`。

## 影片轉粒子（第一幕座頭鯨）

影片要求：純黑背景、頭朝右（頭朝上的影片加 `ROT=cw`）、動物原地游（不移出畫面）、鏡頭固定、整隻在畫面內、沒有氣泡水花。先找出一個完整擺尾週期的起訖格（起訖兩格姿勢相同），再執行：

```
python3 tools/present_video.py 影片.mp4 humpback 24 105 16000 8 48 "署名文字"
```

參數依序為：影片、名稱、起始格、結束格、取樣點數、主成分數、每圈格數。需要 `pip install opencv-python numpy`。背景有白色水花時可加 `MASK=splash`，但水花蓋到身體時效果不佳，建議重新生成影片。
