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

### 基本設定

1. 安裝後會自動開啟設定頁面，或點擊擴充圖示 → 「開啟設定」
2. 填寫以下資訊：
   - **Jira Domain**: 您的 Jira Cloud 網域（例如：`yourcompany.atlassian.net`）
   - **Jira Email**: 您的 Jira 帳號 Email
   - **Jira API Token**: 從 [Atlassian Account Settings](https://id.atlassian.com/manage-profile/security/api-tokens) 建立
   - **代理伺服器 URL**（選填）：如果使用 Python 代理伺服器，請輸入 `http://localhost:5000`
   - **公司欄位 ID**（選填）：如果留空，系統會嘗試自動偵測

### 使用代理伺服器（推薦，解決 Cookie 問題）

如果遇到 CRM API 認證問題（Cookie 無法傳送），可以使用 Python 代理伺服器：

#### 1. 安裝依賴

```bash
pip install flask flask-cors requests
```

或使用 requirements.txt：

```bash
pip install -r requirements.txt
```

#### 2. 啟動代理伺服器

**Windows:**
```bash
# 方式 1: 使用啟動腳本
server\start_server.bat

# 方式 2: 直接執行
py server\crm_proxy_server.py
```

**Linux/Mac:**
```bash
# 方式 1: 使用啟動腳本
chmod +x server/start_server.sh
./server/start_server.sh

# 方式 2: 直接執行
python3 server/crm_proxy_server.py
```

#### 3. 確保已登入

- 在瀏覽器中開啟 `https://promgr.pro.104dc.com/promgr/`
- 完成登入（這會設定 cookie）
- **重要**：代理伺服器會使用瀏覽器的 cookie，所以需要先登入

#### 4. 設定擴充功能

- 在擴充功能設定頁面的「代理伺服器 URL」欄位輸入：`http://localhost:5000`
- 點擊「儲存設定」

#### 5. 使用擴充功能

- 擴充功能會自動透過代理伺服器呼叫 CRM API
- 代理伺服器會自動處理 cookie 認證

**注意**：如果不設定代理伺服器 URL，擴充功能會嘗試直接呼叫 CRM API（可能會有 Cookie 問題）。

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
│   ├── crm-api.js             # CRM API 封裝（直接呼叫）
│   ├── proxy-api.js           # 代理 API 封裝（透過 Python 後端）
│   └── formatter.js           # 評論格式化工具
├── server/
│   ├── crm_proxy_server.py    # Python Flask 代理伺服器
│   ├── start_server.bat       # Windows 啟動腳本
│   ├── start_server.sh        # Linux/Mac 啟動腳本
│   └── README.md              # 伺服器使用說明
├── scripts/
│   └── test_crm_api_*.py      # Python 測試腳本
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
- **Cookie 認證問題**：如果遇到 CRM API 認證失敗，建議使用 Python 代理伺服器（見上方「使用代理伺服器」說明）

## 文件

- [CRM API 使用說明](docs/CRM_API_使用說明.md) - 完整的 CRM API 使用文件，包含端點說明、請求格式、使用範例等
- [代理伺服器使用說明](docs/代理伺服器使用說明.md) - Python 代理伺服器的詳細使用說明
- [測試腳本使用說明](scripts/README_CRM_API_TEST.md) - Python 測試腳本的使用說明

## 開發

### 修改 API 端點

編輯 `utils/crm-api.js` 中的 API 端點和參數格式。詳細的 API 使用說明請參考 [CRM API 使用說明](docs/CRM_API_使用說明.md)。

### 修改評論格式

編輯 `utils/formatter.js` 中的格式化邏輯。

### 除錯

1. **Chrome 擴充功能日誌**
   - 開啟 Chrome DevTools
   - 前往 `chrome://extensions/`
   - 找到此擴充，點擊「檢查檢視：service worker」查看 Background Service Worker 的日誌
   - 在 Jira 頁面按 F12 查看 Content Script 的日誌

2. **代理伺服器日誌**
   - 如果使用代理伺服器，可以在終端機中看到詳細的請求/回應日誌
   - 啟用除錯模式：`py server\crm_proxy_server.py --debug`

### 故障排除

#### CRM API 認證失敗（400/401 錯誤）

**問題**：擴充功能無法存取 CRM API，返回 400 或 401 錯誤。

**解決方案**：
1. 使用 Python 代理伺服器（推薦）
   - 啟動代理伺服器：`py server\crm_proxy_server.py`
   - 在擴充功能設定中輸入代理 URL：`http://localhost:5000`
   - 確保已在瀏覽器中登入到 `https://promgr.pro.104dc.com/promgr/`

2. 檢查 Cookie
   - 開啟瀏覽器開發者工具（F12）
   - 前往 Application > Cookies > `https://promgr.pro.104dc.com`
   - 確認 `promgrAdminSession` cookie 存在且不是 `not_login` 狀態

#### 代理伺服器無法啟動

**問題**：執行 `py server\crm_proxy_server.py` 時出現錯誤。

**解決方案**：
1. 確認已安裝依賴：`pip install flask flask-cors requests`
2. 確認 Python 版本（建議 Python 3.7+）
3. 檢查端口是否被占用：`netstat -ano | findstr :5000` (Windows)
4. 嘗試使用其他端口：`py server\crm_proxy_server.py --port 8080`

## 授權

內部使用專案
