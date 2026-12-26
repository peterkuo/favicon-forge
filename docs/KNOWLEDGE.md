# favicon-forge 專案知識庫

> 最後壓縮日期：2026-12-26
> 本檔為 `favicon-forge` 專案專屬知識（純標準 Markdown、隨專案 Git 保存，換任何 AI 皆可無痛接手）。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

### 專案願景與「為什麼要做」
- 讓開發者與站長免註冊、免上傳 Logo 到不明網站，純靠瀏覽器本機 1 秒產生真實可用的多尺寸 `favicon.ico`、iOS/Android App 圖示、`site.webmanifest` 與 HTML 標籤 ZIP。

### 🏛️ 不可動憲法原則
- 100% 本機記憶體處理、零上傳、零外部執行期 CDN；上傳圖片絕不寫入 `localStorage`、統計或分享網址。
- 產出的 `favicon.ico` 與 `.zip` 必須是真實合規的二進位容器，不可用改副檔名的單一 PNG 魚目混珠。
- 維持 `TASTE.md` 明快實體工具美學：零廉價 emoji 按鈕、80/20 主頁克制、頂列極簡（語系切換收進「？」）。

### 🗣️ 真人關鍵原話摘錄
- `2026-12-26`：「Favicon 與 App 圖示套件產生器（slug: `favicon-forge`）…標記為 `v001 · Beta`…純本機一鍵生成完整網站與 PWA 圖示套件…嚴守新 App 首發 GH 單線解耦原則。」

## 💡 第二層：給人看的技術真相與決策依據

- `2026-12-26`｜**PNG-in-ICO 容器選擇**｜`favicon.ico` 採 Vista 起官方支援的 PNG-in-ICO 格式（封裝 16×16、32×32、48×48 三張真 PNG，標頭 `00 00 01 00 03 00`），無失真 RGBA、體積小且支援所有現代瀏覽器與 OS；若未來需要相容極舊 Windows XP／IE ツール才需補 BMP-in-ICO 分支。
- `2026-12-26`｜**STORE ZIP 無壓縮封裝**｜PNG/ICO 本身已是 deflate 壓縮格式，再壓縮收益幾乎為零；採標準 STORE（method `0`）＋IEEE 802.3 CRC-32 可做到零依賴、毫秒級打包與零串流相容性風險。
- `2026-12-26`｜**iOS `apple-touch-icon.png` 預設補滿底色**｜iOS 主畫面會將透明角轉成純黑；因此預設開啟 `appleOpaque` 並在預覽顯示方形滿底＋iOS 圓角遮罩，避免實機出現黑框。
- `2026-12-26`｜**Beta v001 語系範圍**｜依規格先完成 `zh-TW` 與 `en` 全介面及 18 語 `directory-names.json`，其餘 16 語工具標籤暫時安全回退英文（保留共用 18 語與 `ar` RTL）；轉正移除 `Beta` 前一次補齊。

## ⭐ 第三層：核心決策與踩坑解法

### 關鍵決策
- `2026-12-26`｜**逐步對半降採樣**｜一律先繪於 512×512 畫布再依 `512→256→128→64→48/32/16` 逐步縮小並使用 `imageSmoothingQuality = 'high'`，避免單步直縮到 16px 出現鋸齒糊邊。
- `2026-12-26`｜**`TextMetrics` 光學置中**｜文字模式使用 `actualBoundingBoxAscent/Descent/Left/Right` 計算真實幾何中心，讓 `F`、`A`、`g` 或中文字皆居中。

### 踩坑與解法
- `2026-12-26`｜**`verify.mjs` 離線檢查誤掃 JS 字串中的 `href=`**｜因 `packager.js` 內建產生 `<link rel="icon" href="./favicon.ico">` 的 HTML 範本字串，直接對整份 `offline.html` 跑 `/(?:href|src)=/` 會誤報｜解法：在 `tools/verify.mjs` 先剝除 `<script>` 區塊再嚴格檢查真實 HTML 標籤屬性，並對整份檔案另外檢查零未核准 `https?://`、`goatcounter` 與 `google-site-verification`。

### 🚫 故意不做／已否決方案
- `2026-12-26`｜不把上傳圖片塞進 `localStorage` 或 URL `#` 參數｜避免配額爆炸與隱私外洩風險。
- `2026-12-26`｜不在頂列常駐文字型語系下拉選單｜遵守 R100 保護手機 `390×844` 首屏呼吸感，統一收進「？」頂端。

## 📥 第四層：近期討論收件區

（無）
