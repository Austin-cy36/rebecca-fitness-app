Rebecca Fitness App — 動作示範媒體資料夾
=========================================

呢個資料夾係放「動作示範」嘅。App 會自動幫每個動作搵對應檔名嘅媒體，
會按 .mp4 → .gif → .webp → .jpg → .png 嘅次序逐個試：
  - 搵到 .mp4：訓練頁嗰張動作卡會自動靜音循環播放（撳一下可以暫停／再播）
  - 搵到圖（.gif / .webp / .jpg / .png）：卡片就顯示呢張圖做示範
  - 全部搵唔到：卡片顯示佔位框（寫住應有嘅檔名同可用格式），唔會影響其他功能

一、檔名對照（命名規則：全部細楷、唔好有空格；副檔名用 .mp4 / .gif / .webp / .jpg / .png 其中之一）
----------------------------------------------
星期一 / 四　上肢推
  啞鈴臥推 ............... exercises/dumbbell-bench-press.mp4
  上斜啞鈴推 ............. exercises/incline-dumbbell-press.mp4
  坐姿肩推 ............... exercises/seated-shoulder-press.mp4
  繩索三頭下壓 ........... exercises/cable-tricep-pushdown.mp4

星期二 / 五　上肢拉
  滑輪下拉 ............... exercises/lat-pulldown.mp4
  單臂啞鈴划船 ........... exercises/one-arm-dumbbell-row.mp4
  面拉 Face Pull ......... exercises/face-pull.mp4
  啞鈴二頭彎舉 ........... exercises/dumbbell-bicep-curl.mp4

星期三 / 六　下肢 + 核心（護膝版）
  臀橋 Glute Bridge ...... exercises/glute-bridge.mp4
  啞鈴羅馬尼亞硬舉 ....... exercises/dumbbell-rdl.mp4
  坐姿腿彎舉 ............. exercises/seated-leg-curl.mp4
  靠牆靜蹲（淺角度） ..... exercises/wall-sit.mp4
  死蟲 Dead Bug .......... exercises/dead-bug.mp4

星期日　休息日
  貓牛式伸展 ............. exercises/cat-cow.mp4
  髖屈肌伸展 ............. exercises/hip-flexor-stretch.mp4
  泡沫軸放鬆大腿外側 ..... exercises/foam-roll-it-band.mp4

＊ 上面用 .mp4 做例子：同一個檔名換成 .gif / .webp / .jpg / .png 一樣得，
   例如 exercises/glute-bridge.webp 或者 exercises/wall-sit.jpg。
＊ 同一個動作唔好同時放兩款同名格式（例如 .mp4 + .jpg）：程式只會用排最前嗰個。

二、拍片／剪片建議
------------------
1. 比例 16:9、橫向拍（例如 1280x720 或 1920x1080）；App 用 object-fit: cover 裁切顯示。
2. 每段 3 至 8 秒就夠：一個完整循環（例如落、上各一次）。
3. 格式用 H.264（.mp4）；每段盡量壓到 1–2 MB 以下，手機載入快好多。
4. 第一格畫面最好已經係「開始姿勢」（瀏覽器會靜音自動播放）。
5. 動作要跟返護膝原則：冇跳躍、冇深蹲衝擊，角度淺、速度慢。
6. 冇時間拍片？用一張「開始姿勢」嘅相（.jpg / .webp，約 1280x720）都可以，
   App 會自動當示範圖顯示。

三、加完檔案之後
----------------
1. 唔使改任何程式碼：檔名對就自動生效。
2. Service Worker 會快取靜態檔：如果「換咗同一檔名」嘅新片／新圖，記得去 sw.js 改
   CACHE_VERSION（現時係 v7，即係下次改要 v7 → v8），或者喺瀏覽器清一次網站資料，
   否則可能仍然顯示舊嘅。
3. 影片同圖片都唔會預先快取（precache）：第一次睇嗰陣由網絡下載，之後由快取提供（離線都睇得）。
