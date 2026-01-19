// 評論格式化工具
class CommentFormatter {
  // 格式化 CRM 資料為 Markdown 評論
  formatCRMData(data) {
    const { contacts, customerInfo, customRecords } = data;
    
    let markdown = '## CRM 資料查詢結果\n\n';
    markdown += `*查詢時間: ${new Date().toLocaleString('zh-TW')}*\n\n`;
    markdown += '---\n\n';

    // FAE 工程師資訊（從聯絡人資料中提取）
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

    // 客製維運負責 CS（從版更客戶資訊中提取）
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

    // 客製程式清單（從客製紀錄中提取）
    if (customRecords && customRecords.length > 0) {
      markdown += '### 📋 客製程式與功能清單\n\n';
      const customPrograms = this.extractCustomPrograms(customRecords);
      if (customPrograms.length > 0) {
        customPrograms.forEach((program, index) => {
          markdown += `#### ${index + 1}. ${program.functionName || '未命名功能'}\n\n`;
          if (program.fileName) {
            markdown += `- **檔案名稱**: \`${program.fileName}\`\n`;
          }
          if (program.description) {
            markdown += `- **說明**: ${program.description}\n`;
          }
          if (program.version) {
            markdown += `- **版本**: ${program.version}\n`;
          }
          if (program.updateDate) {
            markdown += `- **更新日期**: ${program.updateDate}\n`;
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

  // 從聯絡人資料中提取 FAE 工程師
  extractFAEEngineers(contacts) {
    // 根據實際 API 回應結構調整
    // 假設 contacts 是陣列，每個元素包含工程師資訊
    const engineers = [];
    
    if (Array.isArray(contacts)) {
      contacts.forEach(contact => {
        // 根據實際欄位名稱調整
        if (contact.role === 'FAE' || contact.type === 'FAE' || contact.title?.includes('FAE')) {
          engineers.push({
            name: contact.name || contact.姓名 || contact.聯絡人,
            email: contact.email || contact.Email || contact.電子郵件,
            phone: contact.phone || contact.Phone || contact.電話
          });
        }
      });
    } else if (contacts && contacts.data) {
      // 如果資料包在 data 屬性中
      return this.extractFAEEngineers(contacts.data);
    }

    return engineers;
  }

  // 從版更客戶資訊中提取 CS 資訊
  extractCSInfo(customerInfo) {
    // 根據實際 API 回應結構調整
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

  // 從客製紀錄中提取客製程式清單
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
      // 如果資料包在 data 屬性中
      return this.extractCustomPrograms(customRecords.data);
    } else if (customRecords && customRecords.programs) {
      // 如果資料包在 programs 屬性中
      return this.extractCustomPrograms(customRecords.programs);
    }

    return programs;
  }

  // 處理空資料情況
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

// 匯出（用於 Service Worker）
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CommentFormatter;
}
