// 代理 API 封裝（透過 Python 後端）
class ProxyCRMAPI {
  constructor(proxyUrl = 'http://localhost:5000') {
    this.proxyUrl = proxyUrl.endsWith('/') ? proxyUrl.slice(0, -1) : proxyUrl;
  }

  // 通用 API 呼叫方法（透過代理伺服器）
  async fetchAPI(endpoint, body = {}) {
    const url = `${this.proxyUrl}/api/crm/${endpoint}`;

    console.log('[Proxy CRM API Request]', {
      url,
      method: 'POST',
      body
    });

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      });

      const responseText = await response.text();
      
      if (!response.ok) {
        let errorMessage = `代理 API 呼叫失敗: ${response.status} ${response.statusText}`;
        try {
          const errorData = JSON.parse(responseText);
          if (errorData.error) {
            errorMessage = errorData.error;
          } else {
            errorMessage += ` - ${responseText}`;
          }
        } catch (e) {
          errorMessage += ` - ${responseText}`;
        }
        throw new Error(errorMessage);
      }

      const data = JSON.parse(responseText);
      
      if (data.success) {
        return data.data;
      } else {
        throw new Error(data.error || '代理 API 返回錯誤');
      }
    } catch (error) {
      console.error(`Proxy CRM API 錯誤 (${endpoint}):`, error);
      console.error(`請求 URL: ${url}`);
      console.error(`請求 Body:`, JSON.stringify(body, null, 2));
      throw error;
    }
  }

  // 查詢聯絡人
  async getContacts(companyName, taxId = null) {
    if (!taxId) {
      throw new Error('聯絡人 API 需要統編（invoice）');
    }

    const body = {
      invoice: taxId,
      haProductNo: 1,
      options: [1, 2, 3]
    };

    return await this.fetchAPI('contacts', body);
  }

  // 查詢版更客戶資訊
  async getCustomerInfo(companyName, taxId = null) {
    if (!taxId) {
      throw new Error('版更客戶 API 需要統編（invoice）');
    }

    const body = {
      invoice: taxId
    };

    return await this.fetchAPI('customer-info', body);
  }

  // 查詢客製紀錄
  async getCustomRecords(companyName, taxId = null) {
    if (!taxId) {
      throw new Error('客製紀錄 API 需要統編（invoice）');
    }

    const body = {
      invoice: taxId
    };

    return await this.fetchAPI('custom-records', body);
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
      this.getContacts(companyName, taxId).catch(() => null),
      this.getCustomerInfo(companyName, taxId).catch(() => null),
      this.getCustomRecords(companyName, taxId).catch(() => null)
    ]);

    return {
      contacts,
      customerInfo,
      customRecords
    };
  }
}

// 匯出
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ProxyCRMAPI;
}
