// CRM API 封裝
class CRMAPI {
  constructor() {
    this.baseUrl = 'https://promgr.pro.104dc.com/promgr';
  }

  // 通用 API 呼叫方法（POST）
  async fetchAPI(endpoint, body = {}) {
    try {
      // 確保 baseUrl 和 endpoint 正確組合（移除多餘的斜線）
      const baseUrl = this.baseUrl.endsWith('/') ? this.baseUrl.slice(0, -1) : this.baseUrl;
      const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
      const url = `${baseUrl}${cleanEndpoint}`;

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`API 呼叫失敗: ${response.status} ${response.statusText} - ${errorText}`);
      }

      const data = await response.json();
      
      // 處理包裝格式：如果回應是 {"code": 200, "data": {...}}，提取內層的 data
      if (data && typeof data === 'object' && 'code' in data && 'data' in data) {
        const innerData = data.data;
        // 如果內層 data 還是包裝格式（例如聯絡人 API），進一步提取
        if (innerData && typeof innerData === 'object' && 'data' in innerData && Array.isArray(innerData.data)) {
          // 聯絡人 API 格式：{"code": 200, "data": {"invoice": "...", "data": [...]}}
          return innerData.data; // 返回實際的陣列資料
        }
        // 版更客戶和客製紀錄 API 格式：{"code": 200, "data": [...]}
        return innerData;
      }
      
      return data;
    } catch (error) {
      console.error(`CRM API 錯誤 (${endpoint}):`, error);
      // 不拋出錯誤，返回空資料以便繼續處理
      return null;
    }
  }

  // 查詢聯絡人
  async getContacts(companyName, taxId = null) {
    if (!taxId) {
      // 聯絡人 API 需要統編，如果沒有統編則返回 null
      return null;
    }

    // 聯絡人 API 需要 invoice, haProductNo, options
    const body = {
      invoice: taxId,
      haProductNo: 1, // 1=eHRMS
      options: [1, 2, 3] // 1=主要聯絡窗口, 2=版更聯絡人, 3=法令聯絡人
    };

    return await this.fetchAPI('/api/ha-crm/contact/get-specific-ha-contacts', body);
  }

  // 查詢版更客戶資訊
  async getCustomerInfo(companyName, taxId = null) {
    if (!taxId) {
      // 版更客戶 API 需要統編
      return null;
    }

    const body = {
      invoice: taxId
    };

    return await this.fetchAPI('/api/ha-crm/customer-update/get-customer-updates', body);
  }

  // 查詢客製紀錄
  async getCustomRecords(companyName, taxId = null) {
    if (!taxId) {
      // 客製紀錄 API 需要統編
      return null;
    }

    const body = {
      invoice: taxId
    };

    return await this.fetchAPI('/api/ha-crm/customize-record/get-customize-records', body);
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
