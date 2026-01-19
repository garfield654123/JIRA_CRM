# 安裝指南

## 前置需求

- Chrome 瀏覽器（版本 88 以上，支援 Manifest V3）
- Jira Cloud 帳號
- Jira API Token（從 Atlassian Account Settings 建立）
- 可存取內部 CRM API（`promgr.pro.104dc.com`）

## 安裝步驟

### 1. 準備圖示檔案

在 `icons/` 資料夾中放置以下圖示檔案：
- `icon16.png` (16x16 像素)
- `icon48.png` (48x48 像素)
- `icon128.png` (128x128 像素)

如果暫時沒有圖示，可以使用任何 PNG 圖片作為臨時圖示。

### 2. 載入擴充到 Chrome

1. 開啟 Chrome 瀏覽器
2. 在網址列輸入 `chrome://extensions/` 並按 Enter
3. 開啟右上角的「開發人員模式」開關
4. 點擊「載入未封裝項目」按鈕
5. 選擇此專案資料夾（`JIRA_CRM`）
6. 擴充應該會自動載入，並開啟設定頁面

### 3. 設定擴充

1. 如果設定頁面沒有自動開啟，可以：
   - 點擊擴充圖示 → 「開啟設定」
   - 或在擴充管理頁面點擊「選項」

2. 填寫以下資訊：
   - **Jira Domain**: 您的 Jira Cloud 網域
     - 例如：`yourcompany.atlassian.net`
     - 不需要包含 `https://`
   
   - **Jira Email**: 您的 Jira 帳號 Email
     - 用於 API 認證
   
   - **Jira API Token**: 您的 API Token
     - 前往 [Atlassian Account Settings](https://id.atlassian.com/manage-profile/security/api-tokens) 建立
     - 點擊「建立 API Token」
     - 複製產生的 Token 並貼到設定中
   
   - **公司欄位 ID**（選填）:
     - 如果留空，系統會嘗試自動偵測「公司」相關欄位
     - 如果需要指定，格式為：`customfield_10001`

3. 點擊「測試連線」確認設定正確

4. 點擊「儲存設定」

## 使用方式

1. 開啟任何 Jira Issue 頁面（URL 包含 `/browse/`）
2. 在頁面上會看到「查詢 CRM 資料」按鈕
3. 點擊按鈕
4. 擴充會自動：
   - 取得 Issue 標題和公司欄位
   - 查詢三個 CRM API
   - 整理資料並以 Markdown 格式張貼評論

## 疑難排解

### 按鈕沒有出現

- 確認您在 Jira Issue 頁面（URL 包含 `/browse/`）
- 重新整理頁面
- 檢查 Chrome 擴充是否已啟用
- 開啟開發者工具（F12）查看 Console 是否有錯誤

### 測試連線失敗

- 確認 Jira Domain 格式正確（不含 `https://`）
- 確認 Email 和 API Token 正確
- 確認 API Token 未過期
- 檢查網路連線

### 查詢失敗

- 確認 Issue 標題或公司欄位有值
- 確認可以存取內部 CRM API
- 開啟開發者工具查看錯誤訊息
- 檢查 Background Service Worker 的日誌：
  - 前往 `chrome://extensions/`
  - 找到此擴充
  - 點擊「檢查檢視：service worker」

### 評論格式不正確

- 檢查 CRM API 回應的資料結構
- 可能需要調整 `utils/formatter.js` 中的資料提取邏輯
- 查看 Service Worker 日誌確認 API 回應內容

## 自訂設定

### 修改 API 端點

編輯 `utils/crm-api.js`，修改以下方法中的端點和參數：
- `getContacts()`
- `getCustomerInfo()`
- `getCustomRecords()`

### 修改評論格式

編輯 `utils/formatter.js`，調整 `formatCRMData()` 方法中的格式化邏輯。

### 修改按鈕位置

編輯 `content/content-script.js`，調整 `createQueryButton()` 方法中的插入邏輯。

## 更新擴充

1. 下載最新版本的程式碼
2. 前往 `chrome://extensions/`
3. 點擊擴充的「重新載入」按鈕
4. 或移除舊版本後重新載入

## 移除擴充

1. 前往 `chrome://extensions/`
2. 找到「Jira CRM 擴充」
3. 點擊「移除」
