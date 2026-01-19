// Background Service Worker
// 將所有必要的類別內嵌在此檔案中，避免 importScripts 的問題

// ========== JiraAPI 類別 ==========
class JiraAPI {
  constructor(domain, apiToken) {
    this.domain = domain;
    this.apiToken = apiToken;
    this.email = null;
    this.baseUrl = `https://${domain}/rest/api/3`;
  }

  getAuthHeaders() {
    const email = this.email;
    const authString = email ? `${email}:${this.apiToken}` : `${this.apiToken}:${this.apiToken}`;
    const auth = btoa(authString);
    return {
      'Authorization': `Basic ${auth}`,
      'Accept': 'application/json',
      'Content-Type': 'application/json'
    };
  }

  async addComment(issueKey, commentBody) {
    try {
      const url = `${this.baseUrl}/issue/${issueKey}/comment`;
      const response = await fetch(url, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({
          body: {
            type: 'doc',
            version: 1,
            content: [
              {
                type: 'paragraph',
                content: [
                  {
                    type: 'text',
                    text: commentBody
                  }
                ]
              }
            ]
          }
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`張貼評論失敗: ${response.status} ${response.statusText} - ${errorText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('張貼評論錯誤:', error);
      throw error;
    }
  }

  markdownToJira(markdown) {
    let jira = markdown;
    jira = jira.replace(/^### (.*$)/gim, 'h3. $1');
    jira = jira.replace(/^## (.*$)/gim, 'h2. $1');
    jira = jira.replace(/^# (.*$)/gim, 'h1. $1');
    jira = jira.replace(/\*\*(.*?)\*\*/g, '*$1*');
    jira = jira.replace(/\*(.*?)\*/g, '_$1_');
    jira = jira.replace(/```([\s\S]*?)```/g, '{code}$1{code}');
    jira = jira.replace(/`([^`]+)`/g, '{{$1}}');
    jira = jira.replace(/^\* (.*$)/gim, '* $1');
    jira = jira.replace(/^- (.*$)/gim, '- $1');
    jira = jira.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '[$1|$2]');
    return jira;
  }

  async addMarkdownComment(issueKey, markdownText) {
    const jiraText = this.markdownToJira(markdownText);
    return await this.addComment(issueKey, jiraText);
  }
}

// ========== CRMAPI 類別 ==========
class CRMAPI {
  constructor() {
    this.baseUrl = 'https://promgr.pro.104dc.com/promgr';
  }

  async fetchAPI(endpoint, params = {}) {
    try {
      const queryString = new URLSearchParams(params).toString();
      // 確保 baseUrl 和 endpoint 正確組合（移除多餘的斜線）
      const baseUrl = this.baseUrl.endsWith('/') ? this.baseUrl.slice(0, -1) : this.baseUrl;
      const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
      const url = queryString 
        ? `${baseUrl}${cleanEndpoint}?${queryString}`
        : `${baseUrl}${cleanEndpoint}`;

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`API 呼叫失敗: ${response.status} ${response.statusText} - ${errorText}`);
      }

      return await response.json();
    } catch (error) {
      console.error(`CRM API 錯誤 (${endpoint}):`, error);
      return null;
    }
  }

  async getContacts(companyName) {
    if (!companyName) return null;
    return await this.fetchAPI('/explorer/HA-CRM%20%E8%81%AF%E7%B5%A1%E4%BA%BA', {
      company: companyName,
    });
  }

  async getCustomerInfo(companyName) {
    if (!companyName) return null;
    return await this.fetchAPI('/explorer/HA-CRM%20%E7%89%88%E6%9B%B4%E5%AE%A2%E6%88%B6', {
      company: companyName,
    });
  }

  async getCustomRecords(companyName) {
    if (!companyName) return null;
    return await this.fetchAPI('/explorer/HA-CRM%20%E5%AE%A2%E8%A3%BD%E7%B4%80%E9%8C%84', {
      company: companyName,
    });
  }

  async queryAll(companyName) {
    if (!companyName) {
      return {
        contacts: null,
        customerInfo: null,
        customRecords: null
      };
    }

    const [contacts, customerInfo, customRecords] = await Promise.all([
      this.getContacts(companyName),
      this.getCustomerInfo(companyName),
      this.getCustomRecords(companyName)
    ]);

    return { contacts, customerInfo, customRecords };
  }
}

// ========== CommentFormatter 類別 ==========
class CommentFormatter {
  formatCRMData(data) {
    const { contacts, customerInfo, customRecords } = data;
    
    let markdown = '## CRM 資料查詢結果\n\n';
    markdown += `*查詢時間: ${new Date().toLocaleString('zh-TW')}*\n\n`;
    markdown += '---\n\n';

    if (contacts && contacts.length > 0) {
      markdown += '### 👤 FAE 工程師\n\n';
      const faeEngineers = this.extractFAEEngineers(contacts);
      if (faeEngineers.length > 0) {
        faeEngineers.forEach(engineer => {
          markdown += `- **${engineer.name || '未知'}**`;
          if (engineer.email) markdown += ` (${engineer.email})`;
          if (engineer.phone) markdown += ` - ${engineer.phone}`;
          markdown += '\n';
        });
      } else {
        markdown += '*未找到 FAE 工程師資訊*\n';
      }
      markdown += '\n';
    }

    if (customerInfo) {
      markdown += '### 🛠️ 客製維運負責 CS\n\n';
      const csInfo = this.extractCSInfo(customerInfo);
      if (csInfo) {
        markdown += `- **負責人**: ${csInfo.name || '未知'}\n`;
        if (csInfo.email) markdown += `- **Email**: ${csInfo.email}\n`;
        if (csInfo.phone) markdown += `- **電話**: ${csInfo.phone}\n`;
      } else {
        markdown += '*未找到客製維運負責 CS 資訊*\n';
      }
      markdown += '\n';
    }

    if (customRecords && customRecords.length > 0) {
      markdown += '### 📋 客製程式與功能清單\n\n';
      const customPrograms = this.extractCustomPrograms(customRecords);
      if (customPrograms.length > 0) {
        customPrograms.forEach((program, index) => {
          markdown += `#### ${index + 1}. ${program.functionName || '未命名功能'}\n\n`;
          if (program.fileName) markdown += `- **檔案名稱**: \`${program.fileName}\`\n`;
          if (program.description) markdown += `- **說明**: ${program.description}\n`;
          if (program.version) markdown += `- **版本**: ${program.version}\n`;
          if (program.updateDate) markdown += `- **更新日期**: ${program.updateDate}\n`;
          markdown += '\n';
        });
      } else {
        markdown += '*未找到客製程式資訊*\n';
      }
    } else {
      markdown += '### 📋 客製程式與功能清單\n\n';
      markdown += '*未找到客製程式資訊*\n';
    }

    markdown += '\n---\n';
    markdown += '\n*此評論由 Jira CRM 擴充自動產生*\n';
    return markdown;
  }

  extractFAEEngineers(contacts) {
    const engineers = [];
    if (Array.isArray(contacts)) {
      contacts.forEach(contact => {
        if (contact.role === 'FAE' || contact.type === 'FAE' || contact.title?.includes('FAE')) {
          engineers.push({
            name: contact.name || contact.姓名 || contact.聯絡人,
            email: contact.email || contact.Email || contact.電子郵件,
            phone: contact.phone || contact.Phone || contact.電話
          });
        }
      });
    } else if (contacts && contacts.data) {
      return this.extractFAEEngineers(contacts.data);
    }
    return engineers;
  }

  extractCSInfo(customerInfo) {
    if (customerInfo && customerInfo.cs) {
      return {
        name: customerInfo.cs.name || customerInfo.cs.姓名,
        email: customerInfo.cs.email || customerInfo.cs.Email,
        phone: customerInfo.cs.phone || customerInfo.cs.電話
      };
    } else if (customerInfo && customerInfo.負責人) {
      return {
        name: customerInfo.負責人,
        email: customerInfo.Email || customerInfo.電子郵件,
        phone: customerInfo.Phone || customerInfo.電話
      };
    }
    return null;
  }

  extractCustomPrograms(customRecords) {
    const programs = [];
    if (Array.isArray(customRecords)) {
      customRecords.forEach(record => {
        programs.push({
          functionName: record.functionName || record.功能名稱 || record.功能 || record.name,
          fileName: record.fileName || record.檔案名稱 || record.檔案 || record.file,
          description: record.description || record.說明 || record.描述,
          version: record.version || record.版本,
          updateDate: record.updateDate || record.更新日期 || record.日期
        });
      });
    } else if (customRecords && customRecords.data) {
      return this.extractCustomPrograms(customRecords.data);
    } else if (customRecords && customRecords.programs) {
      return this.extractCustomPrograms(customRecords.programs);
    }
    return programs;
  }

  formatEmptyResult(companyName) {
    let markdown = '## CRM 資料查詢結果\n\n';
    markdown += `*查詢時間: ${new Date().toLocaleString('zh-TW')}*\n\n`;
    markdown += `*查詢公司: ${companyName || '未指定'}*\n\n`;
    markdown += '---\n\n';
    markdown += '⚠️ **未找到相關資料**\n\n';
    markdown += '可能的原因：\n';
    markdown += '- 公司名稱不正確\n';
    markdown += '- CRM 系統中無此公司資料\n';
    markdown += '- API 連線問題\n\n';
    markdown += '---\n';
    markdown += '\n*此評論由 Jira CRM 擴充自動產生*\n';
    return markdown;
  }
}

// ========== 主要處理邏輯 ==========

// 從標題中提取公司名稱
function extractCompanyFromTitle(title) {
  if (!title) return null;
  const bracketMatch = title.match(/\[([^\]]+)\]/);
  if (bracketMatch) return bracketMatch[1];
  const dashMatch = title.match(/^([^-]+)-/);
  if (dashMatch) return dashMatch[1].trim();
  return null;
}

// 處理 CRM 查詢請求
async function handleQueryCRM(data) {
  const { issueKey, title, company, jiraApiToken, jiraEmail, jiraDomain } = data;

  try {
    if (!issueKey || !jiraApiToken || !jiraDomain) {
      throw new Error('缺少必要參數：Issue Key、Jira API Token 或 Domain');
    }

    let companyName = company;
    if (!companyName && title) {
      companyName = extractCompanyFromTitle(title);
    }

    if (!companyName) {
      throw new Error('無法取得公司名稱，請確認 Issue 標題或公司欄位有正確的值');
    }

    const crmAPI = new CRMAPI();
    const jiraAPI = new JiraAPI(jiraDomain, jiraApiToken);
    if (jiraEmail) {
      jiraAPI.email = jiraEmail;
    }
    const formatter = new CommentFormatter();

    console.log('[Service Worker] 開始查詢 CRM 資料，公司名稱:', companyName);
    const crmData = await crmAPI.queryAll(companyName);

    const hasData = crmData.contacts || crmData.customerInfo || 
                   (crmData.customRecords && crmData.customRecords.length > 0);

    let commentContent;
    if (hasData) {
      commentContent = formatter.formatCRMData(crmData);
    } else {
      commentContent = formatter.formatEmptyResult(companyName);
    }

    console.log('[Service Worker] 準備張貼評論到 Jira Issue:', issueKey);
    await jiraAPI.addMarkdownComment(issueKey, commentContent);

    return {
      success: true,
      message: 'CRM 資料查詢完成並已張貼評論',
      companyName,
      hasData
    };

  } catch (error) {
    console.error('[Service Worker] 處理 CRM 查詢時發生錯誤:', error);
    throw error;
  }
}

// ========== 監聽訊息 ==========
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'queryCRM') {
    handleQueryCRM(request.data)
      .then(result => {
        console.log('[Service Worker] 查詢成功:', result);
        sendResponse({ success: true, data: result });
      })
      .catch(error => {
        console.error('[Service Worker] 查詢失敗:', error);
        sendResponse({ success: false, error: error.message });
      });
    
    return true; // 表示會異步回應
  }
});

// ========== 安裝時的初始化 ==========
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('[Service Worker] Jira CRM 擴充已安裝');
    chrome.runtime.openOptionsPage();
  }
});

console.log('[Service Worker] Jira CRM Service Worker 已載入');
