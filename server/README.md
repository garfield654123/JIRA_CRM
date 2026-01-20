# CRM API 代理伺服器

這個 Python Flask 伺服器作為 Chrome 擴充功能和 CRM API 之間的中間層，使用 `requests.Session()` 自動處理 cookie 認證。

## 安裝

```bash
pip install flask flask-cors requests
```

或使用 requirements.txt：

```bash
pip install -r requirements.txt
```

## 啟動伺服器

```bash
# 使用預設設定（localhost:5000）
py server/crm_proxy_server.py

# 指定端口
py server/crm_proxy_server.py --port 8080

# 啟用除錯模式
py server/crm_proxy_server.py --debug
```

## API 端點

### 1. 健康檢查
```
GET http://localhost:5000/health
```

### 2. 通用代理端點
```
POST http://localhost:5000/api/crm/<endpoint>
```

例如：
```bash
POST http://localhost:5000/api/crm/promgr/api/ha-crm/contact/get-specific-ha-contacts
Body: {
  "invoice": "51712072",
  "haProductNo": 1,
  "options": [1, 2, 3]
}
```

### 3. 便利端點

#### 查詢聯絡人
```
POST http://localhost:5000/api/crm/contacts
Body: {
  "invoice": "51712072",
  "haProductNo": 1,
  "options": [1, 2, 3]
}
```

#### 查詢版更客戶資訊
```
POST http://localhost:5000/api/crm/customer-info
Body: {
  "invoice": "51712072"
}
```

#### 查詢客製紀錄
```
POST http://localhost:5000/api/crm/custom-records
Body: {
  "invoice": "51712072"
}
```

## 回應格式

### 成功回應
```json
{
  "success": true,
  "data": [...],
  "status_code": 200
}
```

### 錯誤回應
```json
{
  "success": false,
  "error": "錯誤訊息",
  "status_code": 400
}
```

## 使用方式

1. **啟動伺服器**
   ```bash
   py server/crm_proxy_server.py
   ```

2. **確保已登入**
   - 在瀏覽器中開啟 `https://promgr.pro.104dc.com/promgr/`
   - 完成登入（這會設定 cookie）

3. **設定 Chrome 擴充功能**
   - 在擴充功能設定中設定代理伺服器地址：`http://localhost:5000`
   - 擴充功能會透過代理伺服器呼叫 CRM API

## 注意事項

- 伺服器使用全域 `requests.Session()` 來管理 cookie
- Cookie 會自動從瀏覽器傳遞到 Python session（如果使用瀏覽器登入）
- 建議在啟動伺服器前先登入到 promgr 網站
- 伺服器預設只監聽 localhost，確保安全性

## 除錯

啟用除錯模式可以看到詳細的請求/回應日誌：

```bash
py server/crm_proxy_server.py --debug
```
