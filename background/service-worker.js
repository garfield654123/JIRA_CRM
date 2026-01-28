// Background Service Worker
// 將所有必要的類別內嵌在此檔案中，避免 importScripts 的問題

// ========== JiraAPI 類別 ==========
class JiraAPI {
  constructor(serverUrl, apiToken) {
    // 支援完整 URL 或舊版的 domain 格式
    if (serverUrl.startsWith('http://') || serverUrl.startsWith('https://')) {
      // 完整 URL 格式
      this.serverUrl = serverUrl.replace(/\/$/, ''); // 移除結尾斜線
    } else {
      // 向後兼容：舊版 domain 格式
      this.serverUrl = `https://${serverUrl}`;
    }
    
    this.apiToken = apiToken;
    this.email = null;
    
    // 判斷是 Jira Cloud 還是 Jira Server，自動選擇 API 版本
    const isCloud = this.serverUrl.includes('atlassian.net');
    this.apiVersion = isCloud ? '3' : '2';
    this.baseUrl = `${this.serverUrl}/rest/api/${this.apiVersion}`;
    
    console.log(`[JiraAPI] 初始化: ${this.serverUrl}, API 版本: ${this.apiVersion}`);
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

  // 將 Markdown 表格轉換為 ADF 表格結構
  markdownToADF(markdown) {
    const lines = markdown.split('\n');
    const content = [];
    let i = 0;
    let currentParagraph = [];
    
    while (i < lines.length) {
      const line = lines[i].trim();
      
      // 檢查是否為表格行（包含 | 符號，且不是空行）
      if (line.includes('|') && line.length > 0) {
        // 檢查是否為分隔行（例如：|---|---| 或 |---|---|）
        const isSeparator = line.match(/^\s*\|[\s\-:]+\|\s*$/);
        
        if (isSeparator) {
          // 分隔行，跳過
          i++;
          continue;
        }
        
        // 找到表格開始，先處理之前的段落
        if (currentParagraph.length > 0) {
          const paragraphText = currentParagraph.join('\n').trim();
          if (paragraphText) {
            const paragraphContent = this.parseMarkdownInline(paragraphText);
            content.push({
              type: 'paragraph',
              content: paragraphContent.length > 0 ? paragraphContent : [{ type: 'text', text: paragraphText }]
            });
          }
          currentParagraph = [];
        }
        
        // 收集表格行
        const tableRows = [];
        let headerRow = null;
        let separatorFound = false;
        
        // 讀取表格行（直到遇到非表格行為止）
        while (i < lines.length) {
          const currentLine = lines[i].trim();
          
          // 如果遇到空行，跳過但繼續讀取表格
          if (currentLine.length === 0) {
            i++;
            continue;
          }
          
          // 檢查是否為分隔行（例如：|------|------| 或 |---|---|）
          // 匹配模式：以 | 開頭和結尾，中間只有連字號、冒號或空格
          if (currentLine.match(/^\s*\|[\s\-:]+\|\s*$/) || currentLine.match(/^[\s]*\|[\s\-:]+\|[\s]*$/)) {
            separatorFound = true;
            i++;
            continue;
          }
          
          // 檢查是否為表格行
          if (currentLine.includes('|')) {
            // 解析表格行（移除首尾的 |）
            const cells = currentLine.split('|')
              .map(cell => cell.trim())
              .filter(cell => cell.length > 0 || currentLine.startsWith('|') || currentLine.endsWith('|'));
            
            // 如果首尾有 |，移除空的首尾元素
            if (currentLine.startsWith('|') && cells.length > 0 && cells[0] === '') {
              cells.shift();
            }
            if (currentLine.endsWith('|') && cells.length > 0 && cells[cells.length - 1] === '') {
              cells.pop();
            }
            
            // 檢查是否整行都是連字號（可能是誤解析的分隔行）
            const isAllDashes = cells.length > 0 && cells.every(cell => /^[\-]+$/.test(cell));
            if (isAllDashes) {
              // 整行都是連字號，當作分隔行處理
              separatorFound = true;
              i++;
              continue;
            }
            
            if (cells.length > 0) {
              if (!headerRow && !separatorFound) {
                // 第一行是標題行
                headerRow = cells;
              } else if (separatorFound || headerRow) {
                // 資料行（只有在找到分隔行或已經有標題行後才添加）
                // 過濾掉整行都是連字號的資料行
                const rowIsAllDashes = cells.every(cell => /^[\-]+$/.test(cell));
                if (!rowIsAllDashes) {
                  tableRows.push(cells);
                }
              }
            }
            
            i++;
          } else {
            // 不是表格行，停止收集
            break;
          }
        }
        
        // 如果有表格資料，建立 ADF 表格結構
        if (headerRow && headerRow.length > 0 && tableRows.length > 0) {
          const tableCells = [];
          
          // 建立標題行
          const headerCells = headerRow.map(cell => ({
            type: 'tableCell',
            attrs: {},
            content: [{
              type: 'paragraph',
              content: this.parseMarkdownInline(cell)
            }]
          }));
          tableCells.push({
            type: 'tableRow',
            content: headerCells
          });
          
          // 建立資料行
          tableRows.forEach(row => {
            // 確保行的欄位數與標題行一致
            const normalizedRow = [];
            for (let j = 0; j < headerRow.length; j++) {
              normalizedRow.push(row[j] || '');
            }
            
            const rowCells = normalizedRow.map(cell => ({
              type: 'tableCell',
              attrs: {},
              content: [{
                type: 'paragraph',
                content: this.parseMarkdownInline(cell)
              }]
            }));
            tableCells.push({
              type: 'tableRow',
              content: rowCells
            });
          });
          
          content.push({
            type: 'table',
            attrs: {},
            content: tableCells
          });
          
          continue;
        }
      }
      
      // 非表格行，收集到當前段落
      if (line.length > 0 || currentParagraph.length > 0) {
        currentParagraph.push(lines[i]);
      }
      
      i++;
    }
    
    // 處理最後的段落
    if (currentParagraph.length > 0) {
      const paragraphText = currentParagraph.join('\n').trim();
      if (paragraphText) {
        const paragraphContent = this.parseMarkdownInline(paragraphText);
        content.push({
          type: 'paragraph',
          content: paragraphContent.length > 0 ? paragraphContent : [{ type: 'text', text: paragraphText }]
        });
      }
    }
    
    return content.length > 0 ? content : [{
      type: 'paragraph',
      content: [{ type: 'text', text: markdown }]
    }];
  }
  
  // 解析 Markdown 行內格式（粗體、斜體等）
  parseMarkdownInline(text) {
    const content = [];
    let i = 0;
    
    while (i < text.length) {
      // 檢查粗體 **text**
      if (text.substr(i, 2) === '**') {
        const endIndex = text.indexOf('**', i + 2);
        if (endIndex !== -1) {
          const boldText = text.substring(i + 2, endIndex);
          content.push({
            type: 'text',
            text: boldText,
            marks: [{ type: 'strong' }]
          });
          i = endIndex + 2;
          continue;
        }
      }
      
      // 檢查斜體 *text*
      if (text[i] === '*' && text[i + 1] !== '*') {
        const endIndex = text.indexOf('*', i + 1);
        if (endIndex !== -1) {
          const italicText = text.substring(i + 1, endIndex);
          content.push({
            type: 'text',
            text: italicText,
            marks: [{ type: 'em' }]
          });
          i = endIndex + 1;
          continue;
        }
      }
      
      // 檢查標題（### 標題）
      if (text[i] === '#' && text[i + 1] === '#' && text[i + 2] === '#') {
        const titleText = text.substring(i + 3).trim();
        return [{
          type: 'text',
          text: titleText,
          marks: [{ type: 'strong' }]
        }];
      }
      
      // 普通文字
      let j = i;
      while (j < text.length && 
             !(text.substr(j, 2) === '**') && 
             !(text[j] === '*' && text[j + 1] !== '*') &&
             !(text[j] === '#' && text[j + 1] === '#' && text[j + 2] === '#')) {
        j++;
      }
      
      if (j > i) {
        const plainText = text.substring(i, j);
        content.push({
          type: 'text',
          text: plainText
        });
        i = j;
      } else {
        content.push({
          type: 'text',
          text: text[i]
        });
        i++;
      }
    }
    
    return content.length > 0 ? content : [{ type: 'text', text: text }];
  }

  async addComment(issueKey, commentBody) {
    try {
      const url = `${this.baseUrl}/issue/${issueKey}/comment`;
      
      // 嘗試將 Markdown 轉換為 ADF 格式
      let adfContent;
      try {
        adfContent = this.markdownToADF(commentBody);
      } catch (error) {
        console.warn('Markdown 轉換失敗，使用純文字格式:', error);
        // 如果轉換失敗，使用純文字格式
        adfContent = [{
          type: 'paragraph',
          content: [{ type: 'text', text: commentBody }]
        }];
      }
      
      const response = await fetch(url, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({
          body: {
            type: 'doc',
            version: 1,
            content: adfContent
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
    // 直接使用 Markdown 格式，讓 addComment 中的 markdownToADF 處理表格轉換
    // 不再轉換為 Jira Wiki 格式，以保留表格結構
    return await this.addComment(issueKey, markdownText);
  }

  // 取得 Issue 詳細資訊
  async getIssue(issueKey) {
    try {
      const url = `${this.baseUrl}/issue/${issueKey}?fields=summary,description,labels,customfield_*`;
      const response = await fetch(url, {
        method: 'GET',
        headers: this.getAuthHeaders()
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`取得 Issue 失敗: ${response.status} ${response.statusText} - ${errorText}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error('Jira API 錯誤:', error);
      throw error;
    }
  }

  // 取得 Issue 的 labels
  async getIssueLabels(issueKey) {
    try {
      const issue = await this.getIssue(issueKey);
      return issue.fields.labels || [];
    } catch (error) {
      console.error('取得 Issue labels 錯誤:', error);
      throw error;
    }
  }

  // 設定 Issue 的 labels（完全替換）
  async setIssueLabels(issueKey, labels) {
    try {
      // 先取得當前的 Issue 資訊
      const issue = await this.getIssue(issueKey);
      const currentLabels = issue.fields.labels || [];
      
      // 計算需要移除和添加的 labels
      const labelsToRemove = currentLabels.filter(label => !labels.includes(label));
      const labelsToAdd = labels.filter(label => !currentLabels.includes(label));
      
      const updateOperations = [];
      
      // 添加需要移除的 labels（每個標籤作為獨立的操作物件）
      labelsToRemove.forEach(label => {
        updateOperations.push({ remove: label });
      });
      
      // 添加需要新增的 labels（每個標籤作為獨立的操作物件）
      labelsToAdd.forEach(label => {
        updateOperations.push({ add: label });
      });
      
      // 如果沒有變更，直接返回
      if (updateOperations.length === 0) {
        return { id: issue.id, key: issue.key, fields: issue.fields };
      }
      
      const url = `${this.baseUrl}/issue/${issueKey}`;
      
      const response = await fetch(url, {
        method: 'PUT',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({
          update: {
            labels: updateOperations
          }
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`設定 Issue labels 失敗: ${response.status} ${response.statusText} - ${errorText}`);
      }

      // 返回更新後的 Issue 資訊
      return await this.getIssue(issueKey);
    } catch (error) {
      console.error('設定 Issue labels 錯誤:', error);
      throw error;
    }
  }
}

// ========== CRMAPI 工具函數 ==========
// 注意：所有 CRM API 呼叫現在都透過 Python 代理伺服器處理
// 此類別僅保留工具函數，不再包含 API 呼叫方法

// 處理 JSON 回應的包裝格式（工具函數）
function processWrappedResponse(data) {
  if (data && typeof data === 'object' && 'code' in data) {
    console.log(`[CRM API] 檢測到包裝格式，code: ${data.code}`);
    
    // 檢查是否有錯誤碼
    if (data.code !== 200 && data.code !== undefined) {
      const errorMsg = data.message || data.error || `API 返回錯誤碼: ${data.code}`;
      console.error(`[CRM API] API 返回錯誤碼:`, data.code, errorMsg);
      throw new Error(errorMsg);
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
          return innerData.data; // 返回實際的陣列資料
        } else {
          console.log(`[CRM API] 第二層 data 存在但不是陣列，類型:`, typeof innerData.data);
        }
      }
      
      // 如果 innerData 本身就是陣列，直接返回（向後相容）
      if (Array.isArray(innerData)) {
        console.log(`[CRM API] 第一層 data 是陣列，直接返回，長度: ${innerData.length}`);
        return innerData;
      }
      
      // 否則返回 innerData 物件
      console.log(`[CRM API] 返回第一層 data 物件`);
      return innerData;
    } else {
      console.log(`[CRM API] 沒有 data 屬性，返回原始資料`);
    }
  } else {
    console.log(`[CRM API] 不是包裝格式，返回原始資料`);
  }
  
  console.log(`[CRM API] 最終返回資料類型:`, typeof data, Array.isArray(data) ? '(陣列)' : '(非陣列)');
  return data;
}

// ========== CommentFormatter 類別 ==========
class CommentFormatter {
  formatCRMData(data) {
    const { contacts, customerInfo, customRecords } = data;
    
    let markdown = '## CRM 資料查詢結果\n\n';
    markdown += `*查詢時間: ${new Date().toLocaleString('zh-TW')}*\n\n`;
    markdown += '---\n\n';

    if (contacts && contacts.length > 0) {
      markdown += '### 👤 主要聯絡人\n\n';
      const faeEngineers = this.extractFAEEngineers(contacts);
      if (faeEngineers.length > 0) {
        faeEngineers.forEach(engineer => {
          markdown += `- **${engineer.name || '未知'}**`;
          if (engineer.email) markdown += ` (${engineer.email})`;
          if (engineer.phone) markdown += ` - ${engineer.phone}`;
          markdown += '\n';
        });
      } else {
        markdown += '*未找到主要聯絡人資訊*\n';
      }
      markdown += '\n';
    }

    // 從版更客戶資訊中提取所有相關人員資訊
    if (customerInfo) {
      const staffInfo = this.extractStaffInfo(customerInfo);
      
      // FAE 窗口
      if (staffInfo.fae) {
        markdown += '### 👤 FAE 窗口\n\n';
        markdown += `- **${staffInfo.fae.name || '未知'}**`;
        if (staffInfo.fae.phone) markdown += ` (分機: ${staffInfo.fae.phone})`;
        markdown += '\n\n';
      }
      
      // 客製窗口（SA）
      if (staffInfo.sa) {
        markdown += '### 🛠️ 客製窗口 (SA)\n\n';
        markdown += `- **${staffInfo.sa.name || '未知'}**`;
        if (staffInfo.sa.phone) markdown += ` (分機: ${staffInfo.sa.phone})`;
        markdown += '\n\n';
      }
      
      // 客製維運窗口
      if (staffInfo.operation) {
        markdown += '### 🔧 客製維運窗口\n\n';
        markdown += `- **${staffInfo.operation.name || '未知'}**`;
        if (staffInfo.operation.phone) markdown += ` (分機: ${staffInfo.operation.phone})`;
        markdown += '\n\n';
      }
      
      // 客服顧問
      if (staffInfo.customerService) {
        markdown += '### 📞 客服顧問\n\n';
        markdown += `- **${staffInfo.customerService.name || '未知'}**`;
        if (staffInfo.customerService.phone) markdown += ` (分機: ${staffInfo.customerService.phone})`;
        markdown += '\n\n';
      }
    }

    if (customRecords && customRecords.length > 0) {
      markdown += '### 📋 客製程式與功能清單\n\n';
      const customPrograms = this.extractCustomPrograms(customRecords);
      if (customPrograms.length > 0) {
        customPrograms.forEach((program, index) => {
          markdown += `#### ${index + 1}. ${program.functionName || '未命名功能'}\n\n`;
          
          // 顯示客製分類資訊
          if (program.customizeClass) {
            markdown += `- **客製大類**: ${program.customizeClass}\n`;
          }
          if (program.customizeSubClass) {
            markdown += `- **客製小類**: ${program.customizeSubClass}\n`;
          }
          
          if (program.fileName) {
            markdown += `- **檔案名稱**: \`${program.fileName}\`\n`;
          }
          if (program.description) {
            markdown += `- **說明**: ${program.description}\n`;
          }
          if (program.engineer) {
            markdown += `- **施作人員**: ${program.engineer}\n`;
          }
          if (program.version) {
            markdown += `- **客製方式**: ${program.version}\n`;
          }
          if (program.updateDate) {
            markdown += `- **施作日期**: ${program.updateDate}\n`;
          }
          if (program.remark) {
            markdown += `- **備註**: ${program.remark}\n`;
          }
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
    // 實際 API 回應格式：[{mdmKey, companyName, contacts: [{name, email, emailSecond, remark}]}]
    const engineers = [];
    
    if (Array.isArray(contacts)) {
      // 遍歷所有公司資料
      for (const companyData of contacts) {
        if (companyData && companyData.contacts && Array.isArray(companyData.contacts)) {
          // 只取第一個聯絡人（主要聯絡窗口）
          const firstContact = companyData.contacts[0];
          if (firstContact && firstContact.name) {
            engineers.push({
              name: firstContact.name,
              email: firstContact.email || firstContact.emailSecond || '',
              phone: firstContact.phone || firstContact.remark || ''
            });
            break; // 只取第一個，找到後就停止
          }
        }
      }
    } else if (contacts && contacts.data) {
      return this.extractFAEEngineers(contacts.data);
    }
    return engineers;
  }

  // 解析人員資訊（格式：員編 姓名 分機）
  parseStaffInfo(staffString) {
    if (!staffString) return null;
    
    // 格式可能是 "0001 路人甲 1234" 或 "0001 路人甲" 或 "路人甲"
    const match = staffString.match(/(\d+)\s+(.+?)(?:\s+(\d+))?$/);
    if (match) {
      return {
        name: match[2].trim(),
        phone: match[3] || ''
      };
    } else {
      // 如果格式不符合，直接返回整個字串作為姓名
      return {
        name: staffString.trim(),
        phone: ''
      };
    }
  }

  // 從版更客戶資訊中提取所有人員資訊
  extractStaffInfo(customerInfo) {
    const staffInfo = {
      fae: null,
      sa: null,
      operation: null,
      customerService: null
    };
    
    // 實際 API 回應格式：[{mdmKey, companyName, faeContact, saContact, operationContact, customerServiceConsultant, ...}]
    if (Array.isArray(customerInfo) && customerInfo.length > 0) {
      // 取第一筆資料（通常只有一筆）
      const info = customerInfo[0];
      
      // FAE 窗口
      if (info.faeContact) {
        staffInfo.fae = this.parseStaffInfo(info.faeContact);
      }
      
      // 客製窗口（SA）- eHRMS 使用 saContact，HRMax 使用 customizationContact
      if (info.saContact) {
        staffInfo.sa = this.parseStaffInfo(info.saContact);
      } else if (info.customizationContact) {
        staffInfo.sa = this.parseStaffInfo(info.customizationContact);
      }
      
      // 客製維運窗口
      if (info.operationContact) {
        staffInfo.operation = this.parseStaffInfo(info.operationContact);
      }
      
      // 客服顧問
      if (info.customerServiceConsultant) {
        staffInfo.customerService = this.parseStaffInfo(info.customerServiceConsultant);
      }
    } else if (customerInfo && customerInfo.cs) {
      // 舊格式支援（向後相容）
      staffInfo.customerService = {
        name: customerInfo.cs.name || customerInfo.cs.姓名 || '',
        phone: customerInfo.cs.phone || customerInfo.cs.電話 || ''
      };
    }

    return staffInfo;
  }

  // 從版更客戶資訊中提取 CS 資訊（保留向後相容）
  extractCSInfo(customerInfo) {
    const staffInfo = this.extractStaffInfo(customerInfo);
    return staffInfo.operation || staffInfo.customerService || null;
  }

  extractCustomPrograms(customRecords) {
    // 實際 API 回應格式：[{mdmKey, companyName, requests: [{customizeClassId, customizeSubClassId, require, details: [...]}]}]
    const programs = [];

    if (Array.isArray(customRecords)) {
      // 遍歷所有公司資料
      customRecords.forEach(companyData => {
        if (companyData && companyData.requests && Array.isArray(companyData.requests)) {
          // 遍歷每個請求
          companyData.requests.forEach(request => {
            if (request && request.details && Array.isArray(request.details)) {
              // 遍歷每個 detail
              request.details.forEach(detail => {
                if (detail) {
                  // 格式化日期（timestamp 轉換為日期字串）
                  let updateDate = '';
                  if (detail.date) {
                    try {
                      const date = new Date(detail.date);
                      updateDate = date.toLocaleDateString('zh-TW');
                    } catch (e) {
                      updateDate = detail.date.toString();
                    }
                  }
                  
                  // 解析施作人員資訊（格式：員編 姓名 分機）
                  let engineerInfo = '';
                  if (detail.evalEngId) {
                    // 格式可能是 "0001 路人甲 1234" 或 "0001 路人甲"
                    const engMatch = detail.evalEngId.match(/(\d+)\s+(.+?)(?:\s+(\d+))?$/);
                    if (engMatch) {
                      engineerInfo = `${engMatch[2].trim()}${engMatch[3] ? ` (分機: ${engMatch[3]})` : ''}`;
                    } else {
                      engineerInfo = detail.evalEngId;
                    }
                  }
                  
                  programs.push({
                    functionName: request.require || request.customizeClassId || '未命名功能',
                    fileName: detail.programName || '',
                    description: detail.customizeDescript || detail.content || '',
                    version: detail.customizeWay || '',
                    updateDate: updateDate,
                    engineer: engineerInfo, // 施作人員
                    customizeClass: request.customizeClassId || '', // 客製大類
                    customizeSubClass: request.customizeSubClassId || '', // 客製小類
                    remark: detail.remark || '' // 備註
                  });
                }
              });
            }
          });
        }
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
  // 支援新版 jiraServerUrl 和舊版 jiraDomain
  const { issueKey, title, company, taxId, jiraApiToken, jiraEmail, jiraServerUrl, jiraDomain } = data;
  
  // 優先使用 jiraServerUrl，向後兼容 jiraDomain
  const jiraServer = jiraServerUrl || (jiraDomain ? `https://${jiraDomain}` : null);

  try {
    if (!issueKey || !jiraApiToken || !jiraServer) {
      throw new Error('缺少必要參數：Issue Key、Jira API Token 或 Server URL');
    }

    // 檢查是否設定代理伺服器 URL
    const result = await chrome.storage.sync.get(['proxyServerUrl']);
    const proxyServerUrl = result.proxyServerUrl;
    
    if (!proxyServerUrl) {
      throw new Error('請在擴充功能設定中設定代理伺服器 URL（例如：http://localhost:5000）');
    }

    let companyName = company;
    if (!companyName && title) {
      companyName = extractCompanyFromTitle(title);
    }

    // 提取統編（優先使用傳入的 taxId，否則嘗試從公司名稱中提取）
    let extractedTaxId = taxId;
    if (!extractedTaxId && companyName) {
      // 嘗試從公司名稱中提取統編（格式：公司名稱[統編] 或 公司名稱-統編）
      const taxIdMatch = companyName.match(/\[(\d{8})\]/) || companyName.match(/-(\d{8})/);
      if (taxIdMatch) {
        extractedTaxId = taxIdMatch[1];
      }
    }

    if (!extractedTaxId) {
      throw new Error('無法取得統編，請確認 Issue 標題、公司欄位或統編欄位有正確的值');
    }

    const jiraAPI = new JiraAPI(jiraServer, jiraApiToken);
    if (jiraEmail) {
      jiraAPI.email = jiraEmail;
    }
    const formatter = new CommentFormatter();

    console.log('[Service Worker] 開始查詢 CRM 資料，統編:', extractedTaxId, '公司名稱:', companyName);
    
    // 取得 Cookie
    const cookies = await new Promise((resolve) => {
      chrome.cookies.getAll({ domain: 'promgr.pro.104dc.com' }, (cookies) => {
        if (chrome.runtime.lastError) {
          console.error('[Service Worker] 取得 cookie 失敗:', chrome.runtime.lastError);
          resolve([]);
        } else {
          resolve(cookies || []);
        }
      });
    });
    
    // 將 cookie 轉換為字串格式
    const cookieString = cookies.map(c => `${c.name}=${c.value}`).join('; ');
    console.log('[Service Worker] Cookie 數量:', cookies.length);
    
    // 透過代理伺服器並行查詢三個 API
    const [contactsResponse, customerInfoResponse, customRecordsResponse] = await Promise.all([
      fetch(`${proxyServerUrl}/api/crm/contacts`, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'X-Cookie': cookieString
        },
        body: JSON.stringify({
          invoice: extractedTaxId,
          haProductNo: 1,
          options: [1] // 只查詢主要聯絡窗口
        })
      }),
      fetch(`${proxyServerUrl}/api/crm/customer-info`, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'X-Cookie': cookieString
        },
        body: JSON.stringify({
          invoice: extractedTaxId
        })
      }),
      fetch(`${proxyServerUrl}/api/crm/custom-records`, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'X-Cookie': cookieString
        },
        body: JSON.stringify({
          invoice: extractedTaxId
        })
      })
    ]);
    
    // 處理回應
    let contacts = null;
    let customerInfo = null;
    let customRecords = null;
    
    if (contactsResponse.ok) {
      const contactsData = await contactsResponse.json();
      if (contactsData.success) {
        contacts = contactsData.data;
      }
    }
    
    if (customerInfoResponse.ok) {
      const customerInfoData = await customerInfoResponse.json();
      if (customerInfoData.success) {
        customerInfo = customerInfoData.data;
      }
    }
    
    if (customRecordsResponse.ok) {
      const customRecordsData = await customRecordsResponse.json();
      if (customRecordsData.success) {
        customRecords = customRecordsData.data;
      }
    }
    
    const crmData = { contacts, customerInfo, customRecords };
    const hasData = crmData.contacts || crmData.customerInfo || 
                   (crmData.customRecords && crmData.customRecords.length > 0);

    let commentContent;
    if (hasData) {
      commentContent = formatter.formatCRMData(crmData);
    } else {
      commentContent = formatter.formatEmptyResult(companyName || extractedTaxId);
    }

    console.log('[Service Worker] 準備張貼評論到 Jira Issue:', issueKey);
    await jiraAPI.addMarkdownComment(issueKey, commentContent);

    return {
      success: true,
      message: 'CRM 資料查詢完成並已張貼評論',
      companyName: companyName || extractedTaxId,
      taxId: extractedTaxId,
      hasData
    };

  } catch (error) {
    console.error('[Service Worker] 處理 CRM 查詢時發生錯誤:', error);
    throw error;
  }
}

// 處理新增評論請求（從 content script 發送）
async function handleAddComment(data) {
  // 支援新版 jiraServerUrl 和舊版 jiraDomain
  const { issueKey, markdown, jiraApiToken, jiraEmail, jiraServerUrl, jiraDomain } = data;
  
  // 優先使用 jiraServerUrl，向後兼容 jiraDomain
  const jiraServer = jiraServerUrl || (jiraDomain ? `https://${jiraDomain}` : null);

  try {
    if (!issueKey || !markdown || !jiraApiToken || !jiraServer) {
      throw new Error('缺少必要參數：Issue Key、Markdown、Jira API Token 或 Server URL');
    }

    const jiraAPI = new JiraAPI(jiraServer, jiraApiToken);
    if (jiraEmail) {
      jiraAPI.email = jiraEmail;
    }

    console.log('[Service Worker] 準備張貼評論到 Jira Issue:', issueKey);
    await jiraAPI.addMarkdownComment(issueKey, markdown);

    return {
      success: true,
      message: '評論已成功張貼到 Jira Issue'
    };

  } catch (error) {
    console.error('[Service Worker] 張貼評論時發生錯誤:', error);
    throw error;
  }
}

// ========== 監聽訊息 ==========
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // 處理 CRM API 呼叫請求（從 content script 發送）
  if (request.action === 'callCRMAPI') {
    // 使用立即執行的 async 函數來處理異步邏輯
    (async () => {
      try {
        // 檢查是否設定代理伺服器 URL
        const result = await chrome.storage.sync.get(['proxyServerUrl']);
        const proxyServerUrl = result.proxyServerUrl;
        
        if (!proxyServerUrl) {
          throw new Error('請在擴充功能設定中設定代理伺服器 URL（例如：http://localhost:5000）');
        }
        
        // 使用代理伺服器
        console.log('[Service Worker] 使用代理伺服器:', proxyServerUrl);
        
        // 取得 Cookie
        const cookies = await new Promise((resolve) => {
          chrome.cookies.getAll({ domain: 'promgr.pro.104dc.com' }, (cookies) => {
            if (chrome.runtime.lastError) {
              console.error('[Service Worker] 取得 cookie 失敗:', chrome.runtime.lastError);
              resolve([]);
            } else {
              resolve(cookies || []);
            }
          });
        });
        
        // 將 cookie 轉換為字串格式
        const cookieString = cookies.map(c => `${c.name}=${c.value}`).join('; ');
        console.log('[Service Worker] Cookie 數量:', cookies.length);
        console.log('[Service Worker] Cookie 名稱:', cookies.map(c => c.name).join(', '));
        
        const { method, companyName, taxId } = request.data;
        let endpoint;
        let body;
        
        // 根據方法設定端點和 body
        if (method === 'getContacts') {
          endpoint = 'contacts';
          body = {
            invoice: taxId,
            haProductNo: 1,
            options: [1] // 只查詢主要聯絡窗口
          };
        } else if (method === 'getCustomerInfo') {
          endpoint = 'customer-info';
          body = { invoice: taxId };
        } else if (method === 'getCustomRecords') {
          endpoint = 'custom-records';
          body = { invoice: taxId };
        } else {
          endpoint = request.data.endpoint;
          body = request.data.body || {};
        }
        
        const url = `${proxyServerUrl}/api/crm/${endpoint}`;
        console.log('[Service Worker] 代理 API 請求:', url);
        
        // 發送請求到代理伺服器，並傳遞 cookie
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json',
            'X-Cookie': cookieString  // 透過自訂標頭傳遞 cookie
          },
          body: JSON.stringify(body)
        });
        
        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`代理伺服器回應錯誤: ${response.status} ${response.statusText} - ${errorText}`);
        }
        
        const responseData = await response.json();
        
        if (responseData.success) {
          console.log('[Service Worker] 代理 API 呼叫成功:', endpoint);
          sendResponse({ success: true, data: responseData.data });
        } else {
          throw new Error(responseData.error || '代理 API 返回錯誤');
        }
      } catch (error) {
        console.error('[Service Worker] CRM API 呼叫失敗:', error);
        sendResponse({ success: false, error: error.message });
      }
    })();
    
    return true; // 表示會異步回應
  }

  // 處理新增評論請求（從 content script 發送，已格式化的 Markdown）
  if (request.action === 'addComment') {
    handleAddComment(request.data)
      .then(result => {
        console.log('[Service Worker] 張貼評論成功:', result);
        sendResponse({ success: true, data: result });
      })
      .catch(error => {
        console.error('[Service Worker] 張貼評論失敗:', error);
        sendResponse({ success: false, error: error.message });
      });
    
    return true; // 表示會異步回應
  }

  // 處理更新 Issue labels 請求
  if (request.action === 'updateIssueLabels') {
    (async () => {
      try {
        const { issueKey, labels } = request.data;
        
        if (!issueKey) {
          throw new Error('缺少 issueKey 參數');
        }
        
        if (!Array.isArray(labels)) {
          throw new Error('labels 必須是陣列');
        }

        // 取得設定（支援新版 jiraServerUrl 和舊版 jiraDomain）
        const settings = await chrome.storage.sync.get(['jiraServerUrl', 'jiraDomain', 'jiraApiToken', 'jiraEmail']);
        
        // 優先使用 jiraServerUrl，向後兼容 jiraDomain
        const jiraServer = settings.jiraServerUrl || (settings.jiraDomain ? `https://${settings.jiraDomain}` : null);
        
        if (!jiraServer || !settings.jiraApiToken) {
          throw new Error('請先在擴充設定中設定 Jira Server URL 和 API Token');
        }

        // 建立 JiraAPI 實例
        const jiraAPI = new JiraAPI(jiraServer, settings.jiraApiToken);
        if (settings.jiraEmail) {
          jiraAPI.email = settings.jiraEmail;
        }

        console.log('[Service Worker] 更新 Issue labels:', issueKey, labels);
        
        // 更新 labels
        const result = await jiraAPI.setIssueLabels(issueKey, labels);
        
        console.log('[Service Worker] 更新 labels 成功:', result);
        sendResponse({ success: true, data: result });
      } catch (error) {
        console.error('[Service Worker] 更新 labels 失敗:', error);
        sendResponse({ success: false, error: error.message });
      }
    })();
    
    return true; // 表示會異步回應
  }

  // 處理取得 Issue labels 請求
  if (request.action === 'getIssueLabels') {
    (async () => {
      try {
        const { issueKey } = request.data;
        
        if (!issueKey) {
          throw new Error('缺少 issueKey 參數');
        }

        // 取得設定（支援新版 jiraServerUrl 和舊版 jiraDomain）
        const settings = await chrome.storage.sync.get(['jiraServerUrl', 'jiraDomain', 'jiraApiToken', 'jiraEmail']);
        
        // 優先使用 jiraServerUrl，向後兼容 jiraDomain
        const jiraServer = settings.jiraServerUrl || (settings.jiraDomain ? `https://${settings.jiraDomain}` : null);
        
        if (!jiraServer || !settings.jiraApiToken) {
          throw new Error('請先在擴充設定中設定 Jira Server URL 和 API Token');
        }

        // 建立 JiraAPI 實例
        const jiraAPI = new JiraAPI(jiraServer, settings.jiraApiToken);
        if (settings.jiraEmail) {
          jiraAPI.email = settings.jiraEmail;
        }

        console.log('[Service Worker] 取得 Issue labels:', issueKey);
        
        // 取得 labels
        const labels = await jiraAPI.getIssueLabels(issueKey);
        
        console.log('[Service Worker] 取得 labels 成功:', labels);
        sendResponse({ success: true, data: labels });
      } catch (error) {
        console.error('[Service Worker] 取得 labels 失敗:', error);
        sendResponse({ success: false, error: error.message });
      }
    })();
    
    return true; // 表示會異步回應
  }

  // 保留 queryCRM 處理器以向後相容（如果還有其他地方使用）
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
  
  // 處理 API 測試請求（從 options page 發送）
  // 處理 API 測試請求（從 options page 發送，透過代理伺服器）
  if (request.action === 'testCRMAPI') {
    // 使用立即執行的 async 函數來處理異步邏輯
    (async () => {
      try {
        // 檢查是否設定代理伺服器 URL
        const result = await chrome.storage.sync.get(['proxyServerUrl']);
        const proxyServerUrl = result.proxyServerUrl;
        
        if (!proxyServerUrl) {
          throw new Error('請在擴充功能設定中設定代理伺服器 URL（例如：http://localhost:5000）');
        }
        
        const { endpoint, body } = request.data;
        
        console.log('[Service Worker] 收到 API 測試請求（透過代理伺服器）:', endpoint);
        console.log('[Service Worker] 代理伺服器 URL:', proxyServerUrl);
        console.log('[Service Worker] 請求 Body:', JSON.stringify(body, null, 2));
        
        // 取得 Cookie
        const cookies = await new Promise((resolve) => {
          chrome.cookies.getAll({ domain: 'promgr.pro.104dc.com' }, (cookies) => {
            if (chrome.runtime.lastError) {
              console.error('[Service Worker] 取得 cookie 失敗:', chrome.runtime.lastError);
              resolve([]);
            } else {
              resolve(cookies || []);
            }
          });
        });
        
        // 將 cookie 轉換為字串格式
        const cookieString = cookies.map(c => `${c.name}=${c.value}`).join('; ');
        console.log('[Service Worker] Cookie 數量:', cookies.length);
        
        // 判斷端點類型（便利端點或完整端點）
        let proxyEndpoint;
        if (endpoint.includes('/contact/get-specific-ha-contacts')) {
          proxyEndpoint = 'contacts';
        } else if (endpoint.includes('/customer-update/get-customer-updates')) {
          proxyEndpoint = 'customer-info';
        } else if (endpoint.includes('/customize-record/get-customize-records')) {
          proxyEndpoint = 'custom-records';
        } else {
          // 使用完整端點路徑（移除 /promgr 前綴如果存在）
          proxyEndpoint = endpoint.replace(/^\/?promgr\//, '');
        }
        
        const url = `${proxyServerUrl}/api/crm/${proxyEndpoint}`;
        console.log('[Service Worker] 代理 API 測試請求:', url);
        
        // 發送請求到代理伺服器
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json',
            'X-Cookie': cookieString
          },
          body: JSON.stringify(body)
        });
        
        if (!response.ok) {
          const errorText = await response.text();
          let status = response.status;
          let statusText = response.statusText;
          
          try {
            const errorData = JSON.parse(errorText);
            if (errorData.error) {
              throw new Error(errorData.error);
            }
          } catch (e) {
            // 不是 JSON，使用原始錯誤
          }
          
          throw new Error(`代理伺服器回應錯誤: ${status} ${statusText} - ${errorText.substring(0, 200)}`);
        }
        
        const responseData = await response.json();
        
        if (responseData.success) {
          console.log('[Service Worker] API 測試成功:', endpoint);
          console.log('[Service Worker] 回應資料:', responseData.data ? (Array.isArray(responseData.data) ? `陣列，長度: ${responseData.data.length}` : `物件，鍵: ${Object.keys(responseData.data).join(', ')}`) : 'null');
          sendResponse({ 
            success: true, 
            data: responseData.data,
            status: responseData.status_code || 200,
            statusText: 'OK'
          });
        } else {
          throw new Error(responseData.error || '代理 API 返回錯誤');
        }
      } catch (error) {
        console.error('[Service Worker] API 測試失敗:', error);
        console.error('[Service Worker] 錯誤訊息:', error.message);
        console.error('[Service Worker] 錯誤堆疊:', error.stack);
        
        // 嘗試從錯誤訊息中提取狀態碼
        let status = 400;
        let statusText = 'Bad Request';
        if (error.message) {
          const statusMatch = error.message.match(/(\d{3})/);
          if (statusMatch) {
            status = parseInt(statusMatch[1]);
          }
          // 嘗試提取狀態文字
          const statusTextMatch = error.message.match(/(\d{3})\s+([A-Za-z\s]+)/);
          if (statusTextMatch) {
            statusText = statusTextMatch[2].trim();
          }
        }
        
        sendResponse({ 
          success: false, 
          error: error.message || String(error),
          status: status,
          statusText: statusText
        });
      }
    })();
    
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
