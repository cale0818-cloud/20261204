# 拾鏈 Linkkeeper

網址與資源分類儲放系統的原生前端示範版，依《網址與資源分類儲放系統_最終系統規格書》實作。

## 開啟示範版

這是純 HTML、CSS 與 JavaScript ES modules，沒有套件安裝需求。因瀏覽器的 ES module 安全限制，請用本機靜態 HTTP 伺服器開啟，不要直接以 `file://` 開啟。可使用附帶的 Node.js 靜態伺服器：

```sh
node scripts/serve.mjs
```

接著開啟 `http://127.0.0.1:8000`。也可部署至任一本機或靜態 HTTP 伺服器。點「使用 Google 登入」會進入模擬帳號；它不會連接 Google 或 Firebase。收藏、資料夾、標籤及設定保存在目前瀏覽器的 `localStorage`。可在設定頁登出或刪除示範資料。

## 功能

- 模擬 Google 登入、登出及登入畫面
- 新增、檢視、編輯、刪除網址收藏；驗證 HTTP(S)、解析來源網站
- 收件匣與巢狀資料夾、同層排序、狀態和期限管理、移轉後刪除資料夾
- 使用者標籤新增、改名、顏色、套用及刪除
- 大小寫不敏感的部分搜尋、資料夾／標籤／來源／狀態／建立日期／期限／逾期篩選
- 首頁最近收藏及逾期項目、獨立逾期清單
- AI 啟用同意、模擬摘要及標籤建議，並可選擇採用
- 手機優先響應式介面及離線／儲存錯誤提示

## 程式結構

- `index.html`：應用程式入口
- `styles.css`：元件樣式、RWD 與手機導覽
- `js/app.js`：hash 路由、畫面渲染、表單驗證與互動
- `js/data-service.js`：可替換的本機資料存取服務及示範資料
- `js/ai-service.js`：可替換的 AI 服務介面；只根據使用者輸入文字產生模擬建議
- `js/url-utils.js`：HTTP(S) 驗證及來源網域／平台名稱正規化
- `scripts/serve.mjs`：無第三方套件的本機靜態預覽伺服器

資料服務與 AI 服務分開，正式整合時可替換 adapter，保留畫面及主要流程。此版本**沒有 Firebase Authentication、Firestore、Security Rules、Firebase AI Logic、App Check 或真正 Google 登入**；模擬登入不提供真實帳號隔離或雲端備份。AI 建議為明確標示的示範文字，不代表讀取或摘要了網頁內容。

## 執行檢查

```sh
node --check js/app.js
node --check js/data-service.js
node --check js/ai-service.js
node --check js/url-utils.js
node tests/smoke.mjs
```

## 正式 Firebase 整合待辦

正式串接時須依規格設定 Google provider、Firestore 使用者專屬路徑與 Security Rules、Firebase AI Logic Gemini Developer API、App Check，以及 GitHub Pages 授權網域。不要將 Gemini API 金鑰、App Check debug token 或服務帳號憑證提交至 repository。
