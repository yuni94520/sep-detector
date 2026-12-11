"""把黑底動物圖轉成發表頁的粒子形狀資料（present/assets/shapes.js）。

用法：python3 tools/present_shapes.py 圖檔資料夾
資料夾內檔名：whale.jpg、laptop.jpg、dolphin.jpg、whaleshark.jpg、polarbear.jpg、jelly.gif（png/jpg/gif 皆可）。
若同名另有 *_depth.png（Gemini 做的深度圖），會優先使用；沒有時以輪廓的距離場「鼓起」推算厚度。

輸出每隻動物兩張縮小後的 8 位元圖（亮度、厚度），以 base64 寫進一個 JS 檔，
瀏覽器端（present/shapes.js 的 imgShape）再依亮度抽樣成 3D 粒子。用 <script> 載入，離線雙擊也能用。
需要：numpy、scipy、Pillow（只在產生資料時用，網站本身不需要）。
"""
import base64, json, os, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

W_OUT = 420            # 輸出寬度（像素）；越大細節越多、檔案越大
THRESH = 0.075         # 亮度高於此值視為動物（背景是純黑）

def load(path):
    im = Image.open(path)
    if getattr(im, "n_frames", 1) > 1:
        im.seek(0)
    return np.asarray(im.convert("RGB"), dtype=np.float32) / 255.0

def process(path, depth_path=None):
    rgb = load(path)
    lum = rgb.max(axis=2)
    mask = lum > THRESH
    mask = ndimage.binary_opening(mask, iterations=2)
    lab, n = ndimage.label(mask)
    if n > 1:                                  # 只留最大的連通區塊（去掉雜點）
        sizes = ndimage.sum(mask, lab, range(1, n + 1))
        keep = 1 + int(np.argmax(sizes))
        big = sizes >= sizes.max() * 0.02      # 也保留夠大的分離部位（例如水母觸手）
        mask = np.isin(lab, [i + 1 for i in np.nonzero(big)[0]])
    mask = ndimage.binary_fill_holes(mask)
    ys, xs = np.nonzero(mask)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    pad = 4
    y0, x0 = max(0, y0 - pad), max(0, x0 - pad)
    y1, x1 = min(mask.shape[0], y1 + pad), min(mask.shape[1], x1 + pad)
    lum, mask = lum[y0:y1, x0:x1], mask[y0:y1, x0:x1]
    h_out = max(8, round(W_OUT * (y1 - y0) / (x1 - x0)))
    # 亮度：局部對比加強，讓皺褶、斑點、鰭的邊緣更明顯
    L = Image.fromarray((lum * 255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(radius=6, percent=120, threshold=2))
    L = np.asarray(L.resize((W_OUT, h_out), Image.LANCZOS), dtype=np.float32) / 255.0
    M = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).resize((W_OUT, h_out), Image.BILINEAR), dtype=np.float32) / 255.0 > 0.5
    if depth_path and os.path.exists(depth_path):
        d = np.asarray(Image.open(depth_path).convert("L"), dtype=np.float32)[y0:y1, x0:x1] / 255.0
        D = np.asarray(Image.fromarray((d * 255).astype(np.uint8)).resize((W_OUT, h_out), Image.BILINEAR), dtype=np.float32) / 255.0
    else:                                      # 由輪廓鼓起：離邊界越遠越厚，圓弧剖面
        dt = ndimage.distance_transform_edt(M)
        D = np.sqrt(np.clip(dt / max(dt.max(), 1), 0, 1))
    L = np.where(M, np.clip(L, 0.02, 1), 0)
    D = np.where(M, D, 0)
    dt = ndimage.distance_transform_edt(M)
    cols = np.nonzero(M.any(axis=0))[0]
    right = M[:, cols[-12:]]                    # 頭部（最右側）中心，給「光點」定位
    head_y = float(np.nonzero(right)[0].mean()) / h_out
    widths = M[: h_out // 2].sum(axis=1)       # 上半部最寬的一列（水母傘緣）
    rim = float(np.argmax(widths)) / h_out
    return {
        "w": W_OUT, "h": h_out, "dmax": round(float(dt.max()), 2), "headY": round(head_y, 4), "rim": round(rim, 4),
        "lum": base64.b64encode((L * 255).astype(np.uint8).tobytes()).decode(),
        "dep": base64.b64encode((D * 255).astype(np.uint8).tobytes()).decode(),
    }

def main(src):
    out = {}
    for f in sorted(os.listdir(src)):
        name, ext = os.path.splitext(f)
        if ext.lower() not in (".png", ".jpg", ".jpeg", ".gif") or name.endswith(("_depth", "_mask")):
            continue
        dp = next((os.path.join(src, name + "_depth" + e) for e in (".png", ".jpg") if os.path.exists(os.path.join(src, name + "_depth" + e))), None)
        out[name] = process(os.path.join(src, f), dp)
        print(name, out[name]["w"], out[name]["h"], "深度圖" if dp else "輪廓鼓起")
    dst = os.path.join(os.path.dirname(__file__), "..", "present", "assets", "shapes.js")
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, "w", encoding="utf-8") as fh:
        fh.write("/* 由 tools/present_shapes.py 產生，請勿手改。每隻動物：亮度與厚度兩張 8 位元圖（base64）。 */\n")
        fh.write("window.IMG_SHAPES=" + json.dumps(out, separators=(",", ":")) + ";\n")
    print("寫入", os.path.normpath(dst), round(os.path.getsize(dst) / 1024), "KB")

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "present/assets/src")
