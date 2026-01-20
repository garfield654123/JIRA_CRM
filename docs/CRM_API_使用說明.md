# CRM API 使用說明

## 📋 目錄

- [基本資訊](#基本資訊)
- [API 端點列表](#api-端點列表)
- [請求格式](#請求格式)
- [回應格式](#回應格式)
- [使用範例](#使用範例)
- [錯誤處理](#錯誤處理)
- [常見問題](#常見問題)

---

## 基本資訊

### Base URL

```
https://promgr.pro.104dc.com/promgr
```

### 認證方式

目前 API 使用 **HTTP Basic Authentication** 或 **無認證**（視實際環境而定）

### 請求標頭

所有請求應包含以下標頭：

```
Accept: application/json
Content-Type: application/json
```

### 網路環境要求

⚠️ **重要**：此 API 需要內網環境或 VPN 連線才能存取

---

## API 端點列表

### 1. 聯絡人 API

查詢特定公司的聯絡人資訊。

#### 端點資訊

- **路徑（Explorer 模式）**：`/explorer/HA-CRM%20%E8%81%AF%E7%B5%A1%E4%BA%BA`
- **路徑（REST API 模式）**：`/api/ha-crm/contact/get-specific-ha-contacts`
- **完整 URL**：`https://promgr.pro.104dc.com/promgr/api/ha-crm/contact/get-specific-ha-contacts`
- **方法**：`POST`
- **說明**：查詢 HA-CRM 系統中的聯絡人資料

#### 請求參數（POST Body）

| 參數名稱 | 類型 | 必填 | 說明 |
|---------|------|------|------|
| `invoice` | string | ✅ 是 | 公司統編（8 位數字） |
| `haProductNo` | number | ✅ 是 | HA 產品編號（見下方產品編號說明） |
| `options` | number[] | ✅ 是 | 聯絡人類別陣列（見下方聯絡人類別說明） |

#### HA 產品編號（haProductNo）

| 編號 | 產品名稱 |
|------|---------|
| 1 | eHRMS |
| 2 | Testing |
| 4 | 薪管 |
| 5 | Web |
| 6 | HRMAX |
| 7 | 其他 |
| 8 | ATS Pro |

#### 聯絡人類別（options）

根據不同的 `haProductNo`，可用的 `options` 值不同：

**haProductNo = 1 (eHRMS)**
- `1`: 主要聯絡窗口
- `2`: 版更聯絡人
- `3`: 法令聯絡人
- `4`: 桌曆寄送對象
- `5`: 滿意度寄送對象
- `6`: 決策者
- `7`: 發票收件人
- `8`: MA聯絡人
- `9`: MA發票收件人

**haProductNo = 2 (Testing)**
- `1`: 測評窗口
- `2`: 專案窗口
- `3`: 決策者
- `4`: 發票收件人

**haProductNo = 4 (薪管)**
- `1`: 主要聯絡窗口
- `2`: 桌曆寄送對象
- `3`: 滿意度寄送對象
- `4`: 決策者
- `5`: 發票收件人

**haProductNo = 5 (Web)**
- `1`: 主要聯絡窗口
- `2`: 決策者
- `3`: 發票收件人

**haProductNo = 6 (HRMAX)**
- `1`: 主要聯絡窗口
- `2`: 版更聯絡人
- `3`: 法令聯絡人
- `4`: 桌曆寄送對象
- `5`: 滿意度寄送對象
- `6`: 決策者
- `7`: 發票收件人
- `8`: MA聯絡人
- `9`: MA發票收件人

**haProductNo = 8 (ATS Pro)**
- `1`: 主要聯絡窗口
- `2`: 決策者
- `3`: 發票收件人

#### 請求範例

**POST 請求（REST API 模式）**

```bash
POST https://promgr.pro.104dc.com/promgr/api/ha-crm/contact/get-specific-ha-contacts
Content-Type: application/json

{
  "invoice": "80161908",
  "haProductNo": 1,
  "options": [1, 2, 3]
}
```

**說明**：查詢統編為 `80161908` 的公司，在 eHRMS 產品中，類別為「主要聯絡窗口」、「版更聯絡人」、「法令聯絡人」的聯絡人。

**POST 請求（Explorer 模式）**

```bash
POST https://promgr.pro.104dc.com/promgr/explorer/HA-CRM%20%E8%81%AF%E7%B5%A1%E4%BA%BA
Content-Type: application/json

{
  "invoice": "80161908",
  "haProductNo": 1,
  "options": [1, 6, 7]
}
```

**說明**：查詢統編為 `80161908` 的公司，在 eHRMS 產品中，類別為「主要聯絡窗口」、「決策者」、「發票收件人」的聯絡人。

#### 回應格式

成功回應（200 OK）：

回應格式為兩層包裝格式 `{"code": 200, "data": {"invoice": "...", "haProductNo": 1, "options": [...], "data": [實際資料]}}`，實際資料在 `data.data` 陣列中：

**完整回應格式：**

```json
{
  "code": 200,
  "data": {
    "invoice": "51712072",
    "haProductNo": 1,
    "options": [1, 2, 3],
    "data": [
      {
        "mdmKey": "1710000001377186",
        "companyName": "星宇航空股份有限公司",
        "contacts": [
          {
            "name": "黃斐嬋",
            "email": "ritahuang@starlux-airlines.com",
            "emailSecond": "",
            "remark": ""
          },
          {
            "name": "楊凱雰",
            "email": "stiffanyyang@starlux-airlines.com",
            "emailSecond": "",
            "remark": ""
          }
        ]
      }
    ]
  }
}
```

**實際資料陣列（需要從 `data.data` 提取）：**

```json
[
  {
    "mdmKey": "1710000001377186",
    "companyName": "星宇航空股份有限公司",
    "contacts": [
      {
        "name": "黃斐嬋",
        "email": "ritahuang@starlux-airlines.com",
        "emailSecond": "",
        "remark": ""
      },
      {
        "name": "楊凱雰",
        "email": "stiffanyyang@starlux-airlines.com",
        "emailSecond": "",
        "remark": ""
      }
    ]
  }
]
```

**注意事項：**
- 回應使用兩層包裝格式（`wrapped_level: 2`）
- 實際聯絡人資料在 `data.data` 陣列中
- 每個元素包含 `mdmKey`、`companyName` 和 `contacts` 陣列
- `contacts` 陣列中的每個物件包含 `name`、`email`、`emailSecond`、`remark` 欄位

---

### 2. 版更客戶資訊 API

查詢版更客戶的詳細資訊。

#### 端點資訊

- **路徑（Explorer 模式）**：`/explorer/HA-CRM%20%E7%89%88%E6%9B%B4%E5%AE%A2%E6%88%B6`
- **路徑（REST API 模式）**：`/api/ha-crm/customer-update/get-customer-updates`
- **完整 URL**：`https://promgr.pro.104dc.com/promgr/api/ha-crm/customer-update/get-customer-updates`
- **方法**：`POST`
- **說明**：查詢版更客戶的詳細資訊，包含負責人、CS 資訊、版更狀態等

#### 請求參數（POST Body）

| 參數名稱 | 類型 | 必填 | 說明 |
|---------|------|------|------|
| `invoice` | string | ✅ 是 | 公司統編（8 位數字） |

#### 請求範例

**POST 請求（REST API 模式）**

```bash
POST https://promgr.pro.104dc.com/promgr/api/ha-crm/customer-update/get-customer-updates
Content-Type: application/json

{
  "invoice": "51712072"
}
```

**POST 請求（Explorer 模式）**

```bash
POST https://promgr.pro.104dc.com/promgr/explorer/HA-CRM%20%E7%89%88%E6%9B%B4%E5%AE%A2%E6%88%B6
Content-Type: application/json

{
  "invoice": "51712072"
}
```

#### 回應格式

成功回應（200 OK）：

回應格式為兩層包裝格式 `{"code": 200, "data": {"invoice": "...", "data": [實際資料]}}`，實際資料在 `data.data` 陣列中：

**完整回應格式：**

```json
{
  "code": 200,
  "data": {
    "invoice": "51712072",
    "data": [
      {
        "mdmKey": "1710000001377186",
        "companyName": "星宇航空股份有限公司",
        "productCodeId": 1,
        "productCodeName": "eHRMS",
        "versionUpdateStatus": 1,
        "versionUpdateStatusName": "1-要版更",
        "maExpireDate": "2026/08/30",
        "sales": "0656 陳璧君 6108",
        "spConsultant": null,
        "importationConsultant": "0349 張卉婕 6128",
        "customerServiceConsultant": null,
        "faeContact": "2176 辜士育 6132",
        "installationEnvironment": 1,
        "installationEnvironmentDesc": "AP、DB分開",
        "saContact": "2431 黃文昱 NA",
        "updateVersionContact": "2431 黃文昱 NA",
        "operationContact": null,
        "formContact": null
      }
    ]
  }
}
```

**實際資料陣列（需要從 `data.data` 提取）：**

```json
[
  {
    "mdmKey": "1710000001377186",
    "companyName": "星宇航空股份有限公司",
    "productCodeId": 1,
    "productCodeName": "eHRMS",
    "versionUpdateStatus": 1,
    "versionUpdateStatusName": "1-要版更",
    "maExpireDate": "2026/08/30",
    "sales": "0656 陳璧君 6108",
    "spConsultant": null,
    "importationConsultant": "0349 張卉婕 6128",
    "customerServiceConsultant": null,
    "faeContact": "2176 辜士育 6132",
    "installationEnvironment": 1,
    "installationEnvironmentDesc": "AP、DB分開",
    "saContact": "2431 黃文昱 NA",
    "updateVersionContact": "2431 黃文昱 NA",
    "operationContact": null,
    "formContact": null
  }
]
```

---

### 3. 客製紀錄 API

查詢客戶的客製化程式紀錄。

#### 端點資訊

- **路徑（Explorer 模式）**：`/explorer/HA-CRM%20%E5%AE%A2%E8%A3%BD%E7%B4%80%E9%8C%84`
- **路徑（REST API 模式）**：`/api/ha-crm/customize-record/get-customize-records`
- **完整 URL**：`https://promgr.pro.104dc.com/promgr/api/ha-crm/customize-record/get-customize-records`
- **方法**：`POST`
- **說明**：查詢客戶的客製化程式開發紀錄

#### 請求參數（POST Body）

| 參數名稱 | 類型 | 必填 | 說明 |
|---------|------|------|------|
| `invoice` | string | ✅ 是 | 公司統編（8 位數字） |

#### 請求範例

**POST 請求（REST API 模式）**

```bash
POST https://promgr.pro.104dc.com/promgr/api/ha-crm/customize-record/get-customize-records
Content-Type: application/json

{
  "invoice": "51712072"
}
```

**POST 請求（Explorer 模式）**

```bash
POST https://promgr.pro.104dc.com/promgr/explorer/HA-CRM%20%E5%AE%A2%E8%A3%BD%E7%B4%80%E9%8C%84
Content-Type: application/json

{
  "invoice": "51712072"
}
```

#### 回應格式

成功回應（200 OK）：

回應格式為兩層包裝格式 `{"code": 200, "data": {"invoice": "...", "data": [實際資料]}}`，實際資料在 `data.data` 陣列中：

**完整回應格式：**

```json
{
  "code": 200,
  "data": {
    "invoice": "51712072",
    "data": [
      {
        "mdmKey": "1710000001377186",
        "companyName": "星宇航空股份有限公司",
        "productCodeId": 1,
        "productCodeName": "eHRMS",
        "requests": [
          {
            "customizeClassId": "9 M2002 薪資報表",
            "customizeSubClassId": "36 M2002-E 薪資袋",
            "require": "E-mail台灣電子薪資袋",
            "details": [
              {
                "content": "E-mail台灣電子薪資袋",
                "evalEngId": "-1",
                "date": 1534299682000,
                "customizeWay": "外掛",
                "programName": "ZZ_COMMON_Pay_Rpt.dll、eHRMS\\Plugin\\COMMON\\Salary_PDF_Mail\\*.*",
                "customizeDescript": "E-mail台灣電子薪資袋關閉\r\n明細畫面\r\n公司\t\r\n產品線\t\r\n客制大類\t\r\n客制小類\t\r\n客制功能\t\r\nE-mail台灣電子薪資袋\r\n客制修改方式\t\r\n元件/網頁名稱\t\r\nZZ_COMMON_Pay_Rpt.dll、eHRMS\\Plugin\\COMMON\\Salary_PDF_Mail\\*.*\r\n客制說明",
                "remark": ""
              }
            ]
          }
        ]
      }
    ]
  }
}
```

**實際資料陣列（需要從 `data.data` 提取）：**

```json
[
  {
    "mdmKey": "1710000001377186",
    "companyName": "星宇航空股份有限公司",
    "productCodeId": 1,
    "productCodeName": "eHRMS",
    "requests": [
      {
        "customizeClassId": "9 M2002 薪資報表",
        "customizeSubClassId": "36 M2002-E 薪資袋",
        "require": "E-mail台灣電子薪資袋",
        "details": [
          {
            "content": "E-mail台灣電子薪資袋",
            "evalEngId": "-1",
            "date": 1534299682000,
            "customizeWay": "外掛",
            "programName": "ZZ_COMMON_Pay_Rpt.dll、eHRMS\\Plugin\\COMMON\\Salary_PDF_Mail\\*.*",
            "customizeDescript": "E-mail台灣電子薪資袋關閉\r\n明細畫面\r\n公司\t\r\n產品線\t\r\n客制大類\t\r\n客制小類\t\r\n客制功能\t\r\nE-mail台灣電子薪資袋\r\n客制修改方式\t\r\n元件/網頁名稱\t\r\nZZ_COMMON_Pay_Rpt.dll、eHRMS\\Plugin\\COMMON\\Salary_PDF_Mail\\*.*\r\n客制說明",
            "remark": ""
          }
        ]
      }
    ]
  }
]
```

**注意事項：**
- 回應使用兩層包裝格式（`wrapped_level: 2`）
- 實際客製紀錄資料在 `data.data` 陣列中
- 每個元素包含 `mdmKey`、`companyName`、`productCodeId`、`productCodeName` 和 `requests` 陣列
- `requests` 陣列中的每個物件包含 `customizeClassId`、`customizeSubClassId`、`require` 和 `details` 陣列

---

## 請求格式

### URL 編碼

使用 Explorer 模式時，端點路徑中的中文字元需要進行 URL 編碼：

- `HA-CRM 聯絡人` → `HA-CRM%20%E8%81%AF%E7%B5%A1%E4%BA%BA`
- `HA-CRM 版更客戶` → `HA-CRM%20%E7%89%88%E6%9B%B4%E5%AE%A2%E6%88%B6`
- `HA-CRM 客製紀錄` → `HA-CRM%20%E5%AE%A2%E8%A3%BD%E7%B4%80%E9%8C%84`

### 查詢參數

使用 GET 請求時，參數以查詢字串（Query String）方式傳遞：

```
?company=廣穎電通&taxId=80161908
```

### 請求主體

使用 POST 請求時，參數以 JSON 格式放在請求主體中。

**聯絡人 API 範例：**

```json
{
  "invoice": "80161908",
  "haProductNo": 1,
  "options": [1, 2, 3]
}
```

**版更客戶 API 範例：**

```json
{
  "invoice": "51712072"
}
```

**客製紀錄 API 範例：**

```json
{
  "invoice": "51712072"
}
```

⚠️ **注意**：所有 API 端點現在都使用 POST 請求，但請求參數格式不同：
- **聯絡人 API**：需要 `invoice`、`haProductNo`、`options`（端點：`/api/ha-crm/contact/get-specific-ha-contacts`，完整 URL：`https://promgr.pro.104dc.com/promgr/api/ha-crm/contact/get-specific-ha-contacts`）
- **版更客戶 API**：只需要 `invoice`（端點：`/api/ha-crm/customer-update/get-customer-updates`，完整 URL：`https://promgr.pro.104dc.com/promgr/api/ha-crm/customer-update/get-customer-updates`）
- **客製紀錄 API**：只需要 `invoice`（端點：`/api/ha-crm/customize-record/get-customize-records`，完整 URL：`https://promgr.pro.104dc.com/promgr/api/ha-crm/customize-record/get-customize-records`）

⚠️ **回應格式**：所有 API 都使用兩層包裝格式 `{"code": 200, "data": {"invoice": "...", "data": [實際資料]}}`，實際資料在 `data.data` 陣列中（`wrapped_level: 2`）：
- **聯絡人 API**：資料結構為 `{"code": 200, "data": {"invoice": "...", "haProductNo": 1, "options": [...], "data": [實際資料]}}`，需要提取 `data.data`，metadata 包含 `invoice`、`haProductNo`、`options`
- **版更客戶 API**：資料結構為 `{"code": 200, "data": {"invoice": "...", "data": [實際資料]}}`，需要提取 `data.data`，metadata 包含 `invoice`
- **客製紀錄 API**：資料結構為 `{"code": 200, "data": {"invoice": "...", "data": [實際資料]}}`，需要提取 `data.data`，metadata 包含 `invoice`

---

## 回應格式

### 成功回應

- **狀態碼**：`200 OK`
- **Content-Type**：`application/json`
- **格式**：JSON 物件或陣列

### 錯誤回應

#### 400 Bad Request

參數錯誤或格式不正確：

**聯絡人 API 常見錯誤：**

```json
{
  "error": "參數錯誤",
  "message": "invoice 為必填欄位"
}
```

```json
{
  "error": "參數錯誤",
  "message": "haProductNo 必須為有效的產品編號"
}
```

```json
{
  "error": "參數錯誤",
  "message": "options 必須為非空陣列"
}
```

**其他 API 常見錯誤：**

```json
{
  "error": "參數錯誤",
  "message": "company 和 taxId 至少需要提供一個"
}
```

#### 404 Not Found

端點不存在或資源未找到：

```json
{
  "error": "Not Found",
  "message": "API endpoint not found"
}
```

#### 500 Internal Server Error

伺服器內部錯誤：

```json
{
  "error": "Internal Server Error",
  "message": "伺服器發生錯誤，請稍後再試"
}
```

### 空資料回應

當查詢結果為空時，API 可能返回：

- 空陣列：`[]`
- 空物件：`{}`
- `null`

這屬於正常情況，表示查詢成功但沒有符合條件的資料。

---

## 使用範例

### Python 範例

#### 使用 requests 套件

```python
import requests
from urllib.parse import urlencode

# API 設定
BASE_URL = 'https://promgr.pro.104dc.com/promgr'
TIMEOUT = 10

# 查詢聯絡人
def get_contacts(invoice, ha_product_no, options):
    """
    查詢聯絡人
    
    Args:
        invoice: 公司統編（8 位數字字串）
        ha_product_no: HA 產品編號（1-8）
        options: 聯絡人類別陣列（例如：[1, 2, 3]）
    
    Returns:
        聯絡人資料列表，失敗時返回 None
    """
    if not invoice or not ha_product_no or not options:
        return None
    
    # REST API 模式（POST）
    endpoint = '/api/ha-crm/contact/get-specific-ha-contacts'
    url = f"{BASE_URL}{endpoint}"
    
    # 準備請求主體
    body = {
        'invoice': invoice,
        'haProductNo': ha_product_no,
        'options': options
    }
    
    try:
        response = requests.post(
            url,
            json=body,
            headers={
                'Accept': 'application/json',
                'Content-Type': 'application/json'
            },
            timeout=TIMEOUT
        )
        
        if response.ok:
            return response.json()
        else:
            print(f"錯誤: {response.status_code} {response.reason}")
            print(f"回應內容: {response.text[:200]}")
            return None
    except Exception as e:
        print(f"請求失敗: {e}")
        return None

# 使用範例
# 查詢 eHRMS 產品的主要聯絡窗口、版更聯絡人、法令聯絡人
contacts = get_contacts(
    invoice='80161908',
    ha_product_no=1,  # eHRMS
    options=[1, 2, 3]  # 主要聯絡窗口、版更聯絡人、法令聯絡人
)

if contacts:
    print(f"找到 {len(contacts)} 筆聯絡人")
    for contact in contacts:
        print(f"- {contact.get('name')}: {contact.get('email')}")
else:
    print("未找到聯絡人或查詢失敗")
```

#### 批次查詢所有資料

```python
import requests
from concurrent.futures import ThreadPoolExecutor

def query_all(invoice, ha_product_no=1, contact_options=None):
    """
    批次查詢所有 CRM 資料
    
    Args:
        invoice: 公司統編（8 位數字字串）
        ha_product_no: HA 產品編號（預設為 1，eHRMS）
        contact_options: 聯絡人類別陣列（預設為 [1, 2, 3]）
    
    Returns:
        包含 contacts, customerInfo, customRecords 的字典
    """
    if not contact_options:
        contact_options = [1, 2, 3]  # 預設：主要聯絡窗口、版更聯絡人、法令聯絡人
    
    def fetch_contacts():
        """查詢聯絡人（POST）"""
        endpoint = '/api/ha-crm/contact/get-specific-ha-contacts'
        url = f"{BASE_URL}{endpoint}"
        body = {
            'invoice': invoice,
            'haProductNo': ha_product_no,
            'options': contact_options
        }
        try:
            response = requests.post(url, json=body, timeout=TIMEOUT)
            return response.json() if response.ok else None
        except:
            return None
    
    def fetch_customer_info():
        """查詢版更客戶資訊（GET，使用舊格式）"""
        endpoint = '/explorer/HA-CRM%20%E7%89%88%E6%9B%B4%E5%AE%A2%E6%88%B6'
        url = f"{BASE_URL}{endpoint}?taxId={invoice}"
        try:
            response = requests.get(url, timeout=TIMEOUT)
            return response.json() if response.ok else None
        except:
            return None
    
    def fetch_custom_records():
        """查詢客製紀錄（GET，使用舊格式）"""
        endpoint = '/explorer/HA-CRM%20%E5%AE%A2%E8%A3%BD%E7%B4%80%E9%8C%84'
        url = f"{BASE_URL}{endpoint}?taxId={invoice}"
        try:
            response = requests.get(url, timeout=TIMEOUT)
            return response.json() if response.ok else None
        except:
            return None
    
    # 並行查詢
    with ThreadPoolExecutor(max_workers=3) as executor:
        contacts_future = executor.submit(fetch_contacts)
        customer_info_future = executor.submit(fetch_customer_info)
        custom_records_future = executor.submit(fetch_custom_records)
        
        results = {
            'contacts': contacts_future.result(),
            'customerInfo': customer_info_future.result(),
            'customRecords': custom_records_future.result()
        }
    
    return results

# 使用範例
all_data = query_all(
    invoice='80161908',
    ha_product_no=1,  # eHRMS
    contact_options=[1, 2, 3, 6, 7]  # 主要聯絡窗口、版更聯絡人、法令聯絡人、決策者、發票收件人
)
print(f"聯絡人: {len(all_data['contacts']) if all_data['contacts'] else 0} 筆")
print(f"客戶資訊: {'有' if all_data['customerInfo'] else '無'}")
print(f"客製紀錄: {len(all_data['customRecords']) if all_data['customRecords'] else 0} 筆")
```

### JavaScript 範例

#### 使用 Fetch API

```javascript
// API 設定
const BASE_URL = 'https://promgr.pro.104dc.com/promgr';

// 查詢聯絡人
async function getContacts(invoice, haProductNo, options) {
  /**
   * 查詢聯絡人
   * @param {string} invoice - 公司統編（8 位數字字串）
   * @param {number} haProductNo - HA 產品編號（1-8）
   * @param {number[]} options - 聯絡人類別陣列（例如：[1, 2, 3]）
   * @returns {Promise<Array|null>} 聯絡人資料列表，失敗時返回 null
   */
  if (!invoice || !haProductNo || !options || !Array.isArray(options)) {
    return null;
  }
  
  // REST API 模式（POST）
  const endpoint = '/api/ha-crm/contact/get-specific-ha-contacts';
  const url = `${BASE_URL}${endpoint}`;
  
  // 準備請求主體
  const body = {
    invoice: invoice,
    haProductNo: haProductNo,
    options: options
  };
  
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
    
    if (response.ok) {
      return await response.json();
    } else {
      const errorText = await response.text();
      console.error(`錯誤: ${response.status} ${response.statusText}`);
      console.error(`回應內容: ${errorText.substring(0, 200)}`);
      return null;
    }
  } catch (error) {
    console.error('請求失敗:', error);
    return null;
  }
}

// 使用範例
// 查詢 eHRMS 產品的主要聯絡窗口、版更聯絡人、法令聯絡人
const contacts = await getContacts(
  '80161908',  // 統編
  1,           // eHRMS
  [1, 2, 3]    // 主要聯絡窗口、版更聯絡人、法令聯絡人
);

if (contacts) {
  console.log(`找到 ${contacts.length} 筆聯絡人`);
  contacts.forEach(contact => {
    console.log(`- ${contact.name}: ${contact.email}`);
  });
} else {
  console.log('未找到聯絡人或查詢失敗');
}
```

#### 使用封裝類別（參考 `utils/crm-api.js`）

```javascript
class CRMAPI {
  constructor() {
    this.baseUrl = 'https://promgr.pro.104dc.com/promgr';
  }

  async fetchAPI(endpoint, params = {}) {
    const queryString = new URLSearchParams(params).toString();
    const baseUrl = this.baseUrl.endsWith('/') 
      ? this.baseUrl.slice(0, -1) 
      : this.baseUrl;
    const cleanEndpoint = endpoint.startsWith('/') 
      ? endpoint 
      : `/${endpoint}`;
    const url = queryString 
      ? `${baseUrl}${cleanEndpoint}?${queryString}`
      : `${baseUrl}${cleanEndpoint}`;

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`API 呼叫失敗: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error(`CRM API 錯誤 (${endpoint}):`, error);
      return null;
    }
  }

  async getContacts(invoice, haProductNo, options) {
    /**
     * 查詢聯絡人
     * @param {string} invoice - 公司統編（8 位數字字串）
     * @param {number} haProductNo - HA 產品編號（1-8）
     * @param {number[]} options - 聯絡人類別陣列
     * @returns {Promise<Array|null>} 聯絡人資料列表
     */
    if (!invoice || !haProductNo || !options || !Array.isArray(options)) {
      return null;
    }
    
    const endpoint = '/api/ha-crm/contact/get-specific-ha-contacts';
    const url = `${this.baseUrl}${endpoint}`;
    
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          invoice: invoice,
          haProductNo: haProductNo,
          options: options
        })
      });
      
      if (!response.ok) {
        throw new Error(`API 呼叫失敗: ${response.status}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error(`CRM API 錯誤 (${endpoint}):`, error);
      return null;
    }
  }

  async getCustomerInfo(invoice) {
    /**
     * 查詢版更客戶資訊
     * @param {string} invoice - 公司統編（8 位數字字串）
     * @returns {Promise<Object|null>} 客戶資訊物件
     */
    if (!invoice) {
      return null;
    }

    const endpoint = '/api/ha-crm/customer/get-customer-info';
    const url = `${this.baseUrl}${endpoint}`;

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          invoice: invoice
        })
      });

      if (!response.ok) {
        throw new Error(`API 呼叫失敗: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error(`CRM API 錯誤 (${endpoint}):`, error);
      return null;
    }
  }

  async getCustomRecords(invoice) {
    /**
     * 查詢客製紀錄
     * @param {string} invoice - 公司統編（8 位數字字串）
     * @returns {Promise<Array|null>} 客製紀錄陣列
     */
    if (!invoice) {
      return null;
    }

    const endpoint = '/api/ha-crm/custom/get-custom-records';
    const url = `${this.baseUrl}${endpoint}`;

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          invoice: invoice
        })
      });

      if (!response.ok) {
        throw new Error(`API 呼叫失敗: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error(`CRM API 錯誤 (${endpoint}):`, error);
      return null;
    }
  }

  async queryAll(invoice, haProductNo = 1, contactOptions = [1, 2, 3]) {
    /**
     * 批次查詢所有 CRM 資料
     * @param {string} invoice - 公司統編（8 位數字字串）
     * @param {number} haProductNo - HA 產品編號（預設為 1，eHRMS）
     * @param {number[]} contactOptions - 聯絡人類別陣列（預設為 [1, 2, 3]）
     * @returns {Promise<Object>} 包含 contacts, customerInfo, customRecords 的物件
     */
    if (!invoice) {
      return {
        contacts: null,
        customerInfo: null,
        customRecords: null
      };
    }

    // 並行查詢三個 API
    const [contacts, customerInfo, customRecords] = await Promise.all([
      this.getContacts(invoice, haProductNo, contactOptions),
      this.getCustomerInfo(invoice),  // POST 請求
      this.getCustomRecords(invoice)  // POST 請求
    ]);

    return { contacts, customerInfo, customRecords };
  }
}

// 使用範例
const crmAPI = new CRMAPI();
const allData = await crmAPI.queryAll(
  '80161908',        // 統編
  1,                 // eHRMS
  [1, 2, 3, 6, 7]    // 主要聯絡窗口、版更聯絡人、法令聯絡人、決策者、發票收件人
);
console.log('聯絡人:', allData.contacts);
console.log('客戶資訊:', allData.customerInfo);
console.log('客製紀錄:', allData.customRecords);
```

---

## 錯誤處理

### 建議的錯誤處理策略

1. **檢查網路連線**：確認是否在內網環境或 VPN 已連線
2. **驗證參數**：
   - 確保 `invoice` 為 8 位數字字串
   - 確保 `haProductNo` 為有效的產品編號（1-8）
   - 確保 `options` 為陣列且包含有效的聯絡人類別
3. **處理空資料**：空陣列或空物件屬於正常情況
4. **超時處理**：設定適當的請求超時時間（建議 10 秒）
5. **重試機制**：對於暫時性錯誤，可以實作重試邏輯

### 錯誤處理範例

```python
import requests
from time import sleep

def validate_contact_params(invoice, ha_product_no, options):
    """驗證聯絡人 API 參數"""
    errors = []
    
    # 驗證統編
    if not invoice or not isinstance(invoice, str) or not invoice.isdigit() or len(invoice) != 8:
        errors.append("invoice 必須為 8 位數字字串")
    
    # 驗證產品編號
    valid_product_nos = [1, 2, 4, 5, 6, 7, 8]
    if ha_product_no not in valid_product_nos:
        errors.append(f"haProductNo 必須為 {valid_product_nos} 其中之一")
    
    # 驗證聯絡人類別
    if not options or not isinstance(options, list) or len(options) == 0:
        errors.append("options 必須為非空陣列")
    
    return errors

def get_contacts_with_retry(invoice, ha_product_no, options, max_retries=3):
    """查詢聯絡人（含參數驗證和重試機制）"""
    # 參數驗證
    validation_errors = validate_contact_params(invoice, ha_product_no, options)
    if validation_errors:
        print("參數驗證失敗:")
        for error in validation_errors:
            print(f"  - {error}")
        return None
    
    # 重試機制
    for attempt in range(max_retries):
        try:
            result = get_contacts(invoice, ha_product_no, options)
            if result is not None:
                return result
        except requests.exceptions.Timeout:
            if attempt < max_retries - 1:
                sleep(2 ** attempt)  # 指數退避
                continue
            raise
        except requests.exceptions.ConnectionError:
            if attempt < max_retries - 1:
                sleep(2 ** attempt)
                continue
            raise
    
    return None
```

---

## 常見問題

### Q1: API 無法連線或超時

**可能原因：**
- 不在內網環境
- VPN 未連線
- 防火牆阻擋
- API 伺服器無法存取

**解決方法：**
1. 確認 VPN 已連線
2. 檢查網路連線狀態
3. 確認可以存取 `promgr.pro.104dc.com`
4. 檢查防火牆設定
5. 聯繫 IT 部門確認網路設定

### Q2: API 返回空資料

**可能原因：**
- 查詢的公司/統編在 CRM 中不存在
- 參數格式不正確
- 指定的聯絡人類別在該產品中不存在
- API 端點路徑錯誤

**解決方法：**
1. 確認統編是否正確（必須為 8 位數字）
2. 檢查 `haProductNo` 是否為有效的產品編號（1, 2, 4, 5, 6, 7, 8）
3. 確認 `options` 中的聯絡人類別是否適用於指定的產品（參考上方「聯絡人類別」表格）
4. 確認 API 端點路徑是否正確
5. 使用實際存在的測試資料驗證

**範例：**
```python
# 錯誤：haProductNo=2 (Testing) 但使用了 eHRMS 的聯絡人類別
get_contacts('80161908', 2, [1, 2, 3])  # Testing 沒有類別 3

# 正確：使用 Testing 產品適用的聯絡人類別
get_contacts('80161908', 2, [1, 2, 4])  # Testing: 測評窗口、專案窗口、發票收件人
```

### Q3: 回應不是有效的 JSON

**可能原因：**
- API 返回 HTML 錯誤頁面
- API 端點路徑不正確
- 伺服器錯誤

**解決方法：**
1. 檢查 API 端點路徑是否正確
2. 查看回應內容確認錯誤類型
3. 聯繫 API 管理員確認端點狀態
4. 檢查請求標頭是否正確

### Q4: Explorer 模式 vs REST API 模式

**Explorer 模式：**
- 使用 `/explorer/` 路徑
- 支援 GET 請求
- 路徑包含 URL 編碼的中文字元
- 目前專案中主要使用此模式

**REST API 模式：**
- 使用 `/api/ha-crm/` 路徑
- 支援 POST 請求
- 路徑為英文，更符合 RESTful 規範
- 需要確認實際環境是否支援

**建議：**
- 優先使用 Explorer 模式（已驗證可用）
- 如需使用 REST API 模式，請先測試確認端點是否可用

### Q5: 統編格式要求

**格式要求：**
- 必須為 8 位數字字串
- 範例：`'80161908'`（正確）、`80161908`（數字型別，需轉換為字串）、`'080161908'`（錯誤，9 位）

**驗證方式：**
```python
import re

def is_valid_invoice(invoice):
    """驗證統編格式"""
    if not isinstance(invoice, str):
        return False
    return bool(re.match(r'^\d{8}$', invoice))

# 使用範例
if is_valid_invoice('80161908'):
    print('統編格式正確')
else:
    print('統編格式錯誤')
```

### Q6: 如何選擇正確的聯絡人類別？

**步驟：**
1. 確認要查詢的產品（`haProductNo`）
2. 參考上方「聯絡人類別」表格，找出該產品適用的類別編號
3. 將需要的類別編號放入 `options` 陣列

**範例：**
```python
# 查詢 eHRMS 產品的主要聯絡窗口和決策者
contacts = get_contacts(
    invoice='80161908',
    ha_product_no=1,      # eHRMS
    options=[1, 6]       # 主要聯絡窗口、決策者
)

# 查詢 Testing 產品的所有聯絡人類別
contacts = get_contacts(
    invoice='80161908',
    ha_product_no=2,     # Testing
    options=[1, 2, 3, 4] # 測評窗口、專案窗口、決策者、發票收件人
)
```

---

## 相關資源

### 專案檔案

- `utils/crm-api.js` - JavaScript 版本的 CRM API 封裝
- `scripts/test_crm_api.py` - Python 測試腳本
- `scripts/test_crm_api_root.ipynb` - Jupyter Notebook 測試檔案
- `options/options.html` - 設定頁面（包含瀏覽器端的測試功能）
- `background/service-worker.js` - Service Worker 中的 CRM API 實作

### 文件

- `scripts/README_CRM_API_TEST.md` - 測試腳本使用說明
- `docs/CRM_API_使用說明.md` - 本文件

### API 文件

- Swagger UI（測試環境）：`https://promgr.pro.104dc-dev.com/promgr/explorer/`
- Swagger UI（正式環境）：`https://promgr.pro.104dc.com/promgr/explorer/`

---

## 更新記錄

- **2024-01-XX**：建立初始版本
- 包含三個主要 API 端點的說明
- 提供 Python 和 JavaScript 使用範例

---

## 聯絡資訊

如有 API 使用問題，請聯繫：
- API 管理員
- IT 部門
- 專案負責人

---

**最後更新**：2024-01-XX
