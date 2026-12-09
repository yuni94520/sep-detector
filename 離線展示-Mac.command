#!/bin/bash
# 離線展示：在本機開一個網頁伺服器，再用瀏覽器開發表頁（Ctrl+C 結束）
cd "$(dirname "$0")"
PORT=8765
URL="http://localhost:$PORT/present.html"
( sleep 1.5; open "$URL" ) &
if command -v python3 >/dev/null 2>&1 && python3 -c "" 2>/dev/null; then exec python3 -m http.server $PORT --bind 127.0.0.1
elif command -v ruby >/dev/null 2>&1; then exec ruby -run -e httpd . -p $PORT -b 127.0.0.1
elif command -v php >/dev/null 2>&1; then exec php -S 127.0.0.1:$PORT
else echo "找不到 python3／ruby／php，請改用 Chrome 直接開 present.html"; open present.html; fi
