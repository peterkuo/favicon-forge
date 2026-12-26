# favicon-forge 專案規則

此為獨立的 GitHub Pages Web App。先讀全域指示指定的共用庫，或相鄰的 ../webapp-kit/AGENTS.md 及其共用章節。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案的具體例外優先。用繁體中文溝通。

- 每次施工先依共用開工流程檢查規範更新。已登記時從共用庫執行 `node tools/audit.mjs changes favicon-forge`，核對收件匣和適用範圍。再按固定順序查本專案的 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`、`docs/RIGHTS.md` 和 Git 工作區；預設嚴格隔離不讀其他專案。
- **分類**：通用型工具（`C` 類，無硬地區限定，公開清單不加 `data-region`）。
- **分享歸類（R053）**：生成器／帶參數設定型工具，分享按鈕置於主頁（輸出可讀摘要＋安全 `#...` 幾何參數連結，絕不夾帶上傳圖片）。
- **版號與 Beta 標記**：`v001 · Beta`（`version.js` 嚴守 `v001` 格式；頁首低調顯示 `· Beta` 與純文字不可點 `by TaiOne`）。
- **語系政策（Beta 期）**：完整繁體中文（`zh-TW`）與英文（`en`）介面，其餘 16 語系暫時安全回退英文工具標籤（保留系統共用 18 語與 `ar` RTL）；`tools/directory-names.json` 已填齊全部 18 語系簡短在地名稱。轉正前須補齊全 18 語工具翻譯並通過 5 角色黑盒假人驗貨（Persona QA）。
- **首發發布原則**：新 App 首發採 GH 單線解耦模式，本機完成驗收、`git commit`、登記 Local 清單與釋鎖，統一交由常駐窗口「GH 發布員」建倉、推送、啟用 Pages 與投遞 `directory-queue`。
- **測試與預覽指令**：
  - `node tools/icons.mjs`（重建自製 `favicon-forge` 圖示）
  - `node tools/prepare-preview.mjs`（同步版號與重建 `offline.html`）
  - `node --test tools/verify.mjs`（18 語、離線白名單、SW 一致性、ICO/ZIP 二進位與分享雜湊驗證）
  - `node tools/preview.mjs`（啟動本機預覽）
