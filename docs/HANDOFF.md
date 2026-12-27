# favicon-forge 接手紀錄

> **交付狀態：`v001 · Beta` 已完成本機交付與驗收，待 GH 發布員統一建倉發布。**
> （本專案未執行 `gh repo create`、`git push` 或啟用 GitHub Pages，依 GH 單線解耦原則交由常駐窗口「GH 發布員」接手。）

## 施工前查核與適用條件

- **查核日期**：2026-12-26
- **規範來源**：`C:\projects\webApp\AGENTS.md`、`webapp-kit\AGENTS.md`、`publishing.md`、`docs\TASTE.md`、`languages.md`、`design.md`、`legal.md`
- **產品分類**：通用型純靜態工具（`C` 類，無硬地區限定，公開清單不標 `data-region`）
- **裝置策略**：全裝置（行動裝置優先，桌機採雙欄工作室排版，手機單欄直覺操作，全控件 ≥ 44×44px）
- **分享歸類（R053）**：生成器／帶參數設定型工具 → 分享按鈕置於**主頁**（`#sharePreset`），僅輸出可讀摘要＋`#...` 幾何文字設計參數，上傳圖片僅留記憶體絕不外傳。
- **意見與許願箱**：位於「？」說明頁底部（`#feedback`），固定指向 `https://peterkuo.github.io/webApps/feedback/?app=favicon-forge&v=v001&lang=...`，保留於 `offline.html` 並於 `tools/verify.mjs` 精確白名單放行。
- **不適用項**：無 Siri 捷徑需求（R035／R038 不適用）、無音訊／麥克風／鏡頭需求、無多難度 AI 或複雜狀態機。
- **Beta 期暫緩項（轉正前補齊）**：完整 16 語系工具內文翻譯（目前 `zh-TW` 與 `en` 完整，其餘 16 語暫時回退英文工具標籤並保留共用 18 語與 `ar` RTL）、5 角色黑盒假人驗貨（Persona QA）、實機 iOS/Android 觸控與主畫面圖示安裝實測。

## 預覽編號與交付版本

- **目前版本**：`v001 · Beta`（`version.js` 為 `const RELEASE = 'v001';`）
- **離線單檔**：已由 `node tools/prepare-preview.mjs` 建置 `offline.html`

## 功能與檔案分工

- `packager.js`：零依賴二進位封裝核心（IEEE 802.3 CRC-32、PNG-in-ICO 多尺寸 16/32/48px 容器、STORE ZIP 打包器、逐步降採樣 `downscaleCanvas`、光學置中 `renderMaster`、`site.webmanifest`、`snippet.html`、`README.txt`、安全 `#...` 分享雜湊編解碼）。
- `app.js`：文字／圖片雙模式設計器、即時 4 情境預覽（淺色分頁、深色分頁、iOS 主畫面、Android 適應性圓形遮罩）＋16/32/48/64px 像素尺寸列、拖曳／選檔、含 Undo Toast 的移除圖片與重設設計（R098/R099）、`localStorage` 安全包裝（`schemaVersion: 1`，不存上傳圖片）。
- `index.html` / `style.css`：Muji 風格低彩度紙本製圖桌美學（`#f5f3ec`／`#2e5244`）、頂列極簡 R100（語系切換收進「？」頂端）、純 SVG 線條圖示（零 emoji 按鈕）、`tabular-nums` 等寬防抖動、`popover="manual"` Top Layer Toast。
- `tools/icons.mjs`：純 Node.js 4×4 超採樣繪製 `icons/app-180.png`、`app-192.png`、`app-512.png`。
- `tools/directory-names.json`：已填齊全部 **18 語系**簡短在地名稱（繁中「網站圖示產生器」、英文「Favicon Packager」）。
- `tools/verify.mjs`：完整保留範本檢查，新增 `offline.html` 嚴格雙白名單（`feedback/` 與 `webApps/`）、ICO 二進位結構與 PNG 簽章、ZIP CRC-32 往返解包與分享參數安全邊界測試。

## 建議公開清單單行簡介（供 GH 發布員與公關參考）

- **en**: Create real multi-size `favicon.ico`, Apple touch icon, PWA PNGs, and HTML `<link>` tags locally in one ZIP — zero uploads.
- **zh-TW**: 100% 本機一鍵打包真實 `favicon.ico`（16/32/48）、iOS/Android App 圖示與 HTML 標籤 ZIP，零上傳離線可用。

## 正式站與清單狀態（待 GH 發布員接手）

- **預計儲存庫**：`https://github.com/peterkuo/favicon-forge`（公開，分支 `main`，Pages 來源 `main` 根目錄）
- **預計正式網址**：`https://peterkuo.github.io/favicon-forge/`
- **Local 測試清單**：已透過 `catalog.mjs --add favicon-forge` 登記（見下方驗證）。
- **GitHub 建倉 / 推送 / Pages / 公開目錄**：待 GH 發布員統一執行，並於上線後投遞 `directory-queue`。
- **歷史版本**：首發 `history/index.json` 為 `[]`。

## 已測項目與結果

- **本機自動化驗證（2026-12-26）**：
  - `node tools/icons.mjs`：PASS（產出 `icons/app-180.png`、`app-192.png`、`app-512.png`，4×4 超採樣純 Node.js 繪製）
  - `node tools/prepare-preview.mjs`：PASS（`Preview v001`，重建 `offline.html`）
  - `node --test tools/verify.mjs`：PASS（`21/21` 通過、`0` 失敗、`0` 略過；涵蓋 18 語欄位、離線雙白名單、SW 快取隔離、GoatCounter 隔離、`history.mjs` 封存安全、`directory-names.json` 18 語、PNG-in-ICO 標頭與位移、ZIP CRC-32 往返解包、分享雜湊邊界安全）
  - `node ../webapp-kit/tools/stability-lint.mjs favicon-forge`：PASS（`0 error(s), 0 warn(s)`）
  - `node ../webapp-kit/tools/stability-smoke.mjs favicon-forge --wait 180`：PASS（`5/5 gates`：clean-load、corrupt-storage、3 viewports overflow、offline-mode、rapid-clicks）
  - **深度 CDP 實瀏覽器檢核（經 `concurrency-gate.mjs` 排隊）**：PASS（實際生成 `33344 B` ZIP，解包核實 11 檔齊全、真實 PNG-in-ICO 16/32/48 與 180/192/512 PNG 尺寸精確；桌機 `1280×800` 與手機 `390×844` 全可見控件與展開面板＋圖片模式通過 `elementFromPoint` Hit-Test 與最小觸控高度；`zh-TW`/`de`/`ar` RTL 零溢位與 `#feedback` 連結參數正確；Reset + Top Layer Toast Undo 與 `localStorage` 重整還原通過；`file://offline.html` 離線實開可正常打包 `33344 B` ZIP；0 `console.error`／`pageerror`）
- **待辦與實機未驗項目（轉正移除 Beta 前補齊）**：
  - GitHub 建倉、推送、Pages 啟用、`directory-queue` 投遞（交由 GH 發布員統一處理）
  - 其餘 16 語系工具專屬標籤完整翻譯
  - 5 角色黑盒假人驗貨（Persona QA）
  - 實機 iPhone Safari / Android Chrome 主畫面圖示安裝與下載 ZIP 解壓驗證

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-26T16:45:36.737Z
- **GitHub 儲存庫**：https://github.com/peterkuo/favicon-forge（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/favicon-forge/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs favicon-forge --sync --queue` 投遞至 `webApps` 待合批收錄。

- 2026-12-27 (v002): 依 R105/R154 補齊 `[hidden] { display: none !important; }` / `#toast:not(:popover-open):not(.show)` 防護，`stability-lint` 0 錯誤與 `stability-smoke` 8/8 通過。
