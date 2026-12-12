# 拾鏈 Linkkeeper

網址與資源分類儲放系統的原生前端示範版，依《網址與資源分類儲放系統_最終系統規格書》實作。

## 開啟示範版

這是純 HTML、CSS 與 JavaScript ES modules，沒有套件安裝需求。因瀏覽器的 ES module 安全限制，請用本機靜態 HTTP 伺服器開啟，不要直接以 `file://` 開啟。可使用附帶的 Node.js 靜態伺服器：

```sh
node scripts/serve.mjs
```

接著開啟 `http://127.0.0.1:8000`。Firebase Web app 設定與 Google Authentication adapter 已準備好；請確認 Firebase Console 已啟用 Google provider，並授權 `127.0.0.1` 網域。Firestore 和安全規則設定完成前，不會有雲端讀寫。首次登入且雲端尚無資料時，若瀏覽器有本機收藏，系統會先顯示筆數並詢問是否上傳；拒絕時本機資料會保留在裝置上。

## 功能

- Firebase Authentication Google 登入、登出及登入畫面
- Firestore per-user 收藏、資料夾、標籤與偏好設定 adapter，以及使用者 UID 安全規則
- 新增、檢視、編輯、刪除網址收藏；驗證 HTTP(S)、解析來源網站
- 收件匣與巢狀資料夾、同層排序、狀態和期限管理、移轉後刪除資料夾
- 使用者標籤新增、改名、顏色、套用及刪除
- 大小寫不敏感的部分搜尋、資料夾／標籤／來源／狀態／建立日期／期限／逾期篩選
- 首頁最近收藏及逾期項目、獨立逾期清單
- AI 啟用同意、Gemini 摘要與標籤建議，及可選擇參考個人收藏的 AI 小助理
- 手機優先響應式介面及離線／儲存錯誤提示

## 程式結構

- `index.html`：應用程式入口
- `styles.css`：元件樣式、RWD 與手機導覽
- `js/app.js`：hash 路由、畫面渲染、表單驗證與互動
- `js/data-service.js`：本機示範資料服務及首次雲端匯入預覽
- `js/firebase-data-service.js`：Firestore 使用者專屬資料服務
- `firestore.rules`：限制使用者只讀寫自己的 Firestore 路徑
- `js/firebase-config.js`：Firebase Web app 公開設定
- `js/firebase-auth.js`：Firebase Authentication Google 登入 adapter
- `js/ai-service.js`：Firebase AI Logic Gemini Developer API、App Check 與摘要／對話呼叫
- `js/url-utils.js`：HTTP(S) 驗證及來源網域／平台名稱正規化
- `scripts/serve.mjs`：無第三方套件的本機靜態預覽伺服器

應用程式使用 Firebase Authentication 與 Firestore Web SDK。Firestore 將資料分別存於 `users/{uid}/resources`、`folders`、`tags` 和 `settings`；規則只允許已登入的相同 UID 讀寫。原有本機資料不會自動上傳，只有在首次登入後明確按「同意並上傳」才會匯入。雲端資料在此瀏覽器及已登入帳號間同步；Firestore Security Rules 必須先部署，再啟用雲端存取。

Gemini 功能透過 Firebase AI Logic 的 Gemini Developer API 呼叫，使用者可在設定中同意後開啟。新增收藏時會將該筆使用者提供的網址／文字和敘述送出以產生摘要、標籤；AI 小助理預設只收到問題和目前對話最近 8 則訊息。勾選「讓 Gemini 搜尋我的收藏」後，會傳送全部收藏及完整資料夾階層，供 Gemini 語意搜尋並回答收藏位置、資料夾和子資料夾數量；勾選狀態會保留至使用者關閉。系統不抓取網頁本文，聊天紀錄不存入 Firestore。使用前必須完成 Firebase Console 的 AI Logic 和 App Check 設定，步驟見下方。

## 執行檢查

```sh
node --check js/app.js
node --check js/data-service.js
node --check js/ai-service.js
node --check js/url-utils.js
node tests/smoke.mjs
```

## 設定 Firebase Google 登入

Firebase 專案 `linkkeeper-e4597` 使用 Spark 免費方案，Web app `Linkkeeper Web` 已建立；Firebase Hosting 尚未啟用。要完成 Google 登入：

1. 確認 **Authentication → Sign-in method** 已啟用 **Google** provider。
2. 確認 **Authentication → Settings → Authorized domains** 已加入本機測試網域 `127.0.0.1`。若日後部署到 GitHub Pages，再加入實際使用的 `使用者名稱.github.io` 網域。
3. `js/firebase-config.js` 已填入該 Web app 的公開設定，無須另貼 API key。
4. 執行 `node scripts/serve.mjs`，開啟 `http://127.0.0.1:8000` 並測試 Google 登入。

Firebase Web app config 會出現在瀏覽器程式碼中，屬於公開設定；Firestore 上線前必須另外部署 Security Rules，以 Firebase Authentication UID 限制資料存取。不要在前端加入服務帳號私鑰或其他伺服器秘密。

## 設定 Firestore 雲端儲存

1. 在 Firebase Console 建立 Cloud Firestore 資料庫，選擇正式模式，不要使用測試模式。資料庫位置建立後不能變更；選擇前先確認希望的區域與 Spark 免費額度適用條件。
2. 在 Firestore Rules 頁面部署本專案的 `firestore.rules`。部署前的正式模式預設會拒絕讀寫；規則只允許登入使用者存取 `users/{自己的 UID}/...`。
3. 使用 Google 登入後，首次登入若本機有收藏，畫面會列出收藏、資料夾和標籤數量。只有按「同意並上傳」才會傳到 Firestore；「先不匯入」會保留本機資料。
4. 每次新增或修改收藏、資料夾、標籤或偏好設定時，內容會存到該登入 UID 的 Firestore 路徑。刪除帳號資料的操作會刪除該 UID 下的雲端文件。

目前前端每次載入工作區會讀取該帳號的收藏、資料夾與標籤集合；大量資料時需再加入分頁以控制讀取量。Firestore 規則部署前請勿啟用雲端寫入。

## 設定 Gemini AI 與 App Check

本專案採用 Firebase Spark 免費方案，不自建 Cloud Functions，也不設定 Cloud Billing。Gemini Developer API 免費層只支援部分模型並有速率／用量上限；免費層的提示和回覆可能用於改善 Google 產品。額度或 App Check 評估額度用完時，AI 暫停使用，不會自動升級付費。實際可用模型和免費額度依 Google 當下文件為準。

1. 在 Firebase Console 的 **Build → AI Logic** 啟用 Firebase AI Logic，選擇 **Gemini Developer API**。本程式目前使用 `gemini-3.5-flash-lite`；不需要把 Gemini API key 加入程式。
2. 在 **App Check** 為 `Linkkeeper Web` 註冊 **reCAPTCHA Enterprise** provider，並設定正式網站網域。若目前只在本機使用，可先完成下列 debug token 登錄；正式網站仍需 provider 及網域設定。
3. 將 reCAPTCHA Enterprise site key 填入 `js/firebase-config.js` 的 `firebaseAppCheckSiteKey`。該 site key 是前端公開設定，不是秘密金鑰。
4. 本機啟動 `node scripts/serve.mjs`，使用 `http://127.0.0.1:8000`。首次呼叫 Gemini 時，App Check SDK 會在瀏覽器開發者工具 Console 顯示本機 debug token。
5. 在 Firebase Console 的 **App Check → Linkkeeper Web → Manage debug tokens** 登錄該 token，然後重新載入頁面。debug token 等同測試憑證，請勿分享、截圖公開或提交 GitHub；若外洩，請在 Console 撤銷並重新產生。
6. 進入應用程式「設定」，閱讀資料使用說明並啟用 Gemini。未完成同意時不會傳送內容。

Firebase AI Logic 的免費層與 Google AI Studio／Gemini App 的個人方案不同。啟用前請確認最新免費層條款；不要傳送密碼、驗證碼、私人訊息或其他敏感資料。不要將 Gemini API key、App Check debug token 或服務帳號憑證提交至 repository。
