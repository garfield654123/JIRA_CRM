# Jira CRM 擴充

在 Jira Cloud Issue 頁面查詢 CRM 資料並自動張貼評論的 Chrome 瀏覽器擴充。

## 功能

- 在 Jira Issue 頁面新增「查詢 CRM 資料」按鈕
- 自動取得 Issue 標題和公司欄位
- 查詢三個 CRM API：
  - 聯絡人（HA-CRM 聯絡人）
  - 版更客戶資訊（HA-CRM 版更客戶）
  - 客製紀錄（HA-CRM 客製紀錄）
- 自動整理資料並以 Markdown 格式張貼評論到 Jira

## 安裝

1. 開啟 Chrome 瀏覽器
2. 前往 `chrome://extensions/`
3. 開啟「開發人員模式」
4. 點擊「載入未封裝項目」
5. 選擇此專案資料夾

## 設定

1. 安裝後會自動開啟設定頁面，或點擊擴充圖示 → 「開啟設定」
2. 填寫以下資訊：
   - **Jira Domain**: 您的 Jira Cloud 網域（例如：`yourcompany.atlassian.net`）
   - **Jira API Token**: 從 [Atlassian Account Settings](https://id.atlassian.com/manage-profile/security/api-tokens) 建立
   - **公司欄位 ID**（選填）：如果留空，系統會嘗試自動偵測

## 使用方式

1. 開啟任何 Jira Issue 頁面
2. 點擊頁面上的「查詢 CRM 資料」按鈕
3. 擴充會自動：
   - 取得 Issue 標題和公司欄位
   - 查詢 CRM 系統
   - 整理資料並張貼評論

## 評論格式

評論會包含以下資訊：

- **FAE 工程師**：聯絡人資訊
- **客製維運負責 CS**：版更客戶資訊中的負責人
- **客製程式與功能清單**：所有客製程式、功能名稱和對應檔案名稱

## 專案結構

```
JIRA_CRM/
├── manifest.json              # Chrome Extension 設定檔
├── content/
│   └── content-script.js      # 注入到 Jira 頁面的腳本
├── background/
│   └── service-worker.js      # Background Service Worker
├── options/
│   ├── options.html           # 設定頁面 HTML
│   └── options.js             # 設定頁面邏輯
├── popup/
│   ├── popup.html             # 彈出視窗
│   └── popup.js
├── utils/
│   ├── jira-api.js            # Jira API 封裝
│   ├── crm-api.js             # CRM API 封裝
│   └── formatter.js           # 評論格式化工具
├── styles/
│   └── content.css            # 按鈕樣式
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

## 注意事項

- 需要 Chrome 瀏覽器（支援 Manifest V3）
- 需要 Jira Cloud（不支援 Jira Server/Data Center）
- CRM API 需要在內網環境或可存取 `promgr.pro.104dc.com`
- 需要有效的 Jira API Token

## 文件

- [CRM API 使用說明](docs/CRM_API_使用說明.md) - 完整的 CRM API 使用文件，包含端點說明、請求格式、使用範例等
- [測試腳本使用說明](scripts/README_CRM_API_TEST.md) - Python 測試腳本的使用說明

## 開發

### 修改 API 端點

編輯 `utils/crm-api.js` 中的 API 端點和參數格式。詳細的 API 使用說明請參考 [CRM API 使用說明](docs/CRM_API_使用說明.md)。

### 修改評論格式

編輯 `utils/formatter.js` 中的格式化邏輯。

### 除錯

1. 開啟 Chrome DevTools
2. 前往 `chrome://extensions/`
3. 找到此擴充，點擊「檢查檢視：service worker」查看 Background Service Worker 的日誌
4. 在 Jira 頁面按 F12 查看 Content Script 的日誌

## 授權

內部使用專案
