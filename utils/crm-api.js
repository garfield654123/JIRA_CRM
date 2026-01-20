// CRM API 封裝
class CRMAPI {
  constructor() {
    this.baseUrl = 'https://promgr.pro.104dc.com';
  }

  // 通用 API 呼叫方法（POST）- 使用 XMLHttpRequest 以確保 cookie 正確傳送
  async fetchAPI(endpoint, body = {}) {
    // 確保 baseUrl 和 endpoint 正確組合
    // baseUrl: https://promgr.pro.104dc.com
    // endpoint: /promgr/api/ha-crm/... (已經包含 /promgr 前綴)
    const baseUrl = this.baseUrl.endsWith('/') ? this.baseUrl.slice(0, -1) : this.baseUrl;
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const url = `${baseUrl}${cleanEndpoint}`;
    const method = 'POST';

    // 在 console 中顯示完整的 API 請求資訊
    console.log('[CRM API Request]', {
      url,
      method,
      body
    });

    return new Promise((resolve, reject) => {
      // 使用頁面本身的 XMLHttpRequest（確保可以存取 cookie）
      const xhr = new window.XMLHttpRequest();
      
      xhr.open(method, url, true);
      
      // 設定請求標頭
      xhr.setRequestHeader('Accept', 'application/json');
      xhr.setRequestHeader('Content-Type', 'application/json');
      
      // 添加 Referer 標頭，讓請求看起來像是從 promgr 頁面發出的
      // 使用 /promgr/ 路徑作為 Referer
      try {
        xhr.setRequestHeader('Referer', `${baseUrl}/promgr/`);
      } catch (e) {
        // 某些瀏覽器可能不允許設定 Referer，忽略錯誤
        console.warn('[CRM API] 無法設定 Referer:', e);
      }
      
      // 重要：設定 withCredentials 為 true，確保 cookie 會被傳送
      xhr.withCredentials = true;
      
      // 設定回應處理
      xhr.onload = function() {
        const responseText = xhr.responseText;
        const status = xhr.status;
        const statusText = xhr.statusText;
        
        console.log(`[CRM API] HTTP 狀態: ${status} ${statusText}`);
        console.log(`[CRM API] Content-Type: ${xhr.getResponseHeader('Content-Type') || 'unknown'}`);
        
        if (status >= 200 && status < 300) {
          // 成功回應
          try {
            const data = JSON.parse(responseText);
            console.log(`[CRM API] 原始 JSON 回應結構:`, {
              hasCode: 'code' in data,
              code: data?.code,
              hasData: 'data' in data,
              dataType: typeof data?.data,
              isDataArray: Array.isArray(data?.data),
              dataKeys: data?.data && typeof data?.data === 'object' ? Object.keys(data?.data) : null
            });
            
            // 處理包裝格式：如果回應是 {"code": 200, "data": {...}}，提取內層的 data
            if (data && typeof data === 'object' && 'code' in data) {
              console.log(`[CRM API] 檢測到包裝格式，code: ${data.code}`);
              
              // 檢查是否有錯誤碼
              if (data.code !== 200 && data.code !== undefined) {
                const errorMsg = data.message || data.error || `API 返回錯誤碼: ${data.code}`;
                console.error(`[CRM API] API 返回錯誤碼:`, data.code, errorMsg);
                reject(new Error(errorMsg));
                return;
              }
              
              if ('data' in data) {
                const innerData = data.data;
                console.log(`[CRM API] 第一層 data 類型:`, typeof innerData, Array.isArray(innerData) ? '(陣列)' : '(非陣列)');
                console.log(`[CRM API] 第一層 data 內容:`, innerData && typeof innerData === 'object' ? Object.keys(innerData) : innerData);
                
                // 所有 API 都有兩層包裝：{"code": 200, "data": {"invoice": "...", "data": [...]}}
                // 檢查內層 data 是否還有 data 屬性（陣列）
                if (innerData && typeof innerData === 'object' && 'data' in innerData) {
                  console.log(`[CRM API] 檢測到第二層 data，類型:`, typeof innerData.data, Array.isArray(innerData.data) ? '(陣列)' : '(非陣列)');
                  
                  if (Array.isArray(innerData.data)) {
                    // 聯絡人、版更客戶、客製紀錄 API 格式：{"code": 200, "data": {"invoice": "...", "data": [...]}}
                    console.log(`[CRM API] 返回第二層 data 陣列，長度: ${innerData.data.length}`);
                    resolve(innerData.data); // 返回實際的陣列資料
                    return;
                  } else {
                    console.log(`[CRM API] 第二層 data 存在但不是陣列，類型:`, typeof innerData.data);
                  }
                }
                
                // 如果 innerData 本身就是陣列，直接返回（向後相容）
                if (Array.isArray(innerData)) {
                  console.log(`[CRM API] 第一層 data 是陣列，直接返回，長度: ${innerData.length}`);
                  resolve(innerData);
                  return;
                }
                
                // 否則返回 innerData 物件
                console.log(`[CRM API] 返回第一層 data 物件`);
                resolve(innerData);
                return;
              } else {
                console.log(`[CRM API] 沒有 data 屬性，返回原始資料`);
              }
            } else {
              console.log(`[CRM API] 不是包裝格式，返回原始資料`);
            }
            
            console.log(`[CRM API] 最終返回資料類型:`, typeof data, Array.isArray(data) ? '(陣列)' : '(非陣列)');
            resolve(data);
          } catch (e) {
            console.error(`[CRM API] JSON 解析失敗:`, e);
            console.error(`[CRM API] 回應文字 (前 500 字元):`, responseText.substring(0, 500));
            reject(new Error(`無法解析 JSON 回應: ${responseText.substring(0, 200)}`));
          }
        } else {
          // 錯誤回應
          let errorMessage = `API 呼叫失敗: ${status} ${statusText}`;
          try {
            const errorData = JSON.parse(responseText);
            if (errorData.message) {
              errorMessage += ` - ${errorData.message}`;
            } else if (errorData.error) {
              errorMessage += ` - ${errorData.error}`;
            } else {
              errorMessage += ` - ${responseText}`;
            }
          } catch (e) {
            errorMessage += ` - ${responseText || '空回應'}`;
          }
          console.error(`[CRM API] 錯誤詳情:`, {
            endpoint: endpoint,
            status: status,
            statusText: statusText,
            responseText: responseText,
            contentType: xhr.getResponseHeader('Content-Type')
          });
          reject(new Error(errorMessage));
        }
      };
      
      // 設定錯誤處理
      xhr.onerror = function() {
        console.error(`[CRM API] 網路錯誤:`, {
          endpoint: endpoint,
          url: url
        });
        reject(new Error(`網路錯誤：無法連接到 ${url}`));
      };
      
      xhr.ontimeout = function() {
        console.error(`[CRM API] 請求逾時:`, {
          endpoint: endpoint,
          url: url
        });
        reject(new Error(`請求逾時：${url}`));
      };
      
      // 設定逾時（10 秒）
      xhr.timeout = 10000;
      
      // 發送請求
      try {
        xhr.send(JSON.stringify(body));
      } catch (error) {
        console.error(`CRM API 錯誤 (${endpoint}):`, error);
        console.error(`請求 URL: ${url}`);
        console.error(`請求 Body:`, JSON.stringify(body, null, 2));
        reject(error);
      }
    });
  }

  // 查詢聯絡人
  async getContacts(companyName, taxId = null) {
    // 必填欄位檢查：invoice, haProductNo, options
    if (!taxId) {
      console.error('[CRM API] 聯絡人 API 錯誤: invoice 為必填欄位');
      throw new Error('聯絡人 API 需要統編（invoice）');
    }

    // 聯絡人 API 必填欄位：invoice, haProductNo, options
    const body = {
      invoice: taxId, // 必填：公司統編（8位數字）
      haProductNo: 1, // 必填：HA 產品編號（1=eHRMS）
      options: [1] // 必填：聯絡人類別陣列（只查詢主要聯絡窗口）
    };

    return await this.fetchAPI('/promgr/api/ha-crm/contact/get-specific-ha-contacts', body);
  }

  // 查詢版更客戶資訊
  async getCustomerInfo(companyName, taxId = null) {
    // 必填欄位檢查：invoice
    if (!taxId) {
      console.error('[CRM API] 版更客戶 API 錯誤: invoice 為必填欄位');
      throw new Error('版更客戶 API 需要統編（invoice）');
    }

    const body = {
      invoice: taxId // 必填：公司統編（8位數字）
    };

    return await this.fetchAPI('/promgr/api/ha-crm/customer-update/get-customer-updates', body);
  }

  // 查詢客製紀錄
  async getCustomRecords(companyName, taxId = null) {
    // 必填欄位檢查：invoice
    if (!taxId) {
      console.error('[CRM API] 客製紀錄 API 錯誤: invoice 為必填欄位');
      throw new Error('客製紀錄 API 需要統編（invoice）');
    }

    const body = {
      invoice: taxId // 必填：公司統編（8位數字）
    };

    return await this.fetchAPI('/promgr/api/ha-crm/customize-record/get-customize-records', body);
  }

  // 批次查詢所有資料
  async queryAll(companyName, taxId = null) {
    if (!companyName && !taxId) {
      return {
        contacts: null,
        customerInfo: null,
        customRecords: null
      };
    }

    // 並行查詢三個 API
    const [contacts, customerInfo, customRecords] = await Promise.all([
      this.getContacts(companyName, taxId),
      this.getCustomerInfo(companyName, taxId),
      this.getCustomRecords(companyName, taxId)
    ]);

    return {
      contacts,
      customerInfo,
      customRecords
    };
  }
}

// 匯出（用於 Service Worker）
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CRMAPI;
}
