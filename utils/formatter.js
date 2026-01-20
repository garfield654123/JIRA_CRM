// 評論格式化工具
class CommentFormatter {
  // 格式化 CRM 資料為 Markdown 評論
  formatCRMData(data) {
    const { contacts, customerInfo, customRecords } = data;
    
    let markdown = '## CRM 資料查詢結果\n\n';
    markdown += `*查詢時間: ${new Date().toLocaleString('zh-TW')}*\n\n`;
    markdown += '---\n\n';

    // 建立聯絡人/維運CS/客製維運表格
    const contactRows = [];
    
    // 主要聯絡人（從聯絡人 API 提取，只取第一個）
    const faeEngineers = contacts && contacts.length > 0 ? this.extractFAEEngineers(contacts) : [];
    if (faeEngineers.length > 0) {
      const contact = faeEngineers[0];
      contactRows.push({
        role: '主要聯絡人',
        name: contact.name || '-',
        phone: contact.phone || '-',
        email: contact.email || '-'
      });
    }
    
    // 從版更客戶資訊中提取相關人員資訊
    let staffInfo = null;
    if (customerInfo) {
      staffInfo = this.extractStaffInfo(customerInfo);
      
      // 維運CS（客服顧問）
      if (staffInfo.customerService) {
        contactRows.push({
          role: '維運CS',
          name: staffInfo.customerService.name || '-',
          phone: staffInfo.customerService.phone || '-',
          email: '-'
        });
      }
      
      // 客製維運
      if (staffInfo.operation) {
        contactRows.push({
          role: '客製維運',
          name: staffInfo.operation.name || '-',
          phone: staffInfo.operation.phone || '-',
          email: '-'
        });
      }
    }
    
    // 輸出聯絡人表格
    if (contactRows.length > 0) {
      markdown += '### 聯絡人/維運CS/客製維運\n\n';
      markdown += '| 角色 | 姓名 | 分機 | Email |\n';
      markdown += '|------|------|------|-------|\n';
      contactRows.forEach(row => {
        markdown += `| ${row.role} | ${row.name} | ${row.phone} | ${row.email} |\n`;
      });
      markdown += '\n';
    } else {
      markdown += '### 聯絡人/維運CS/客製維運\n\n';
      markdown += '*未找到相關人員資訊*\n\n';
    }

    // 客製程式清單（從客製紀錄中提取）
    const customPrograms = customRecords && customRecords.length > 0 
      ? this.extractCustomPrograms(customRecords) 
      : [];
    
    if (customPrograms.length > 0) {
      markdown += '### 客製程式\n\n';
      markdown += '| 客製分類 | 檔案名稱 | 施作人 | 備註 |\n';
      markdown += '|----------|----------|--------|------|\n';
      
      customPrograms.forEach(program => {
        // 提取客製大類和小類的中文部分
        const customizeClassChinese = program.customizeClass 
          ? this.extractChineseFromClassId(program.customizeClass) 
          : '';
        const customizeSubClassChinese = program.customizeSubClass 
          ? this.extractChineseFromClassId(program.customizeSubClass) 
          : '';
        
        // 組合客製分類（大類 - 小類）
        let customizeCategory = '';
        if (customizeClassChinese && customizeSubClassChinese) {
          customizeCategory = `${customizeClassChinese} - ${customizeSubClassChinese}`;
        } else if (customizeClassChinese) {
          customizeCategory = customizeClassChinese;
        } else if (customizeSubClassChinese) {
          customizeCategory = customizeSubClassChinese;
        } else {
          customizeCategory = '-';
        }
        
        // 檔案名稱
        const fileName = program.fileName || '-';
        
        // 施作人
        const engineer = program.engineer || '-';
        
        // 備註
        const remark = program.remark || '-';
        
        markdown += `| ${customizeCategory} | ${fileName} | ${engineer} | ${remark} |\n`;
      });
      markdown += '\n';
    } else {
      markdown += '### 客製程式\n\n';
      markdown += '*未找到客製程式資訊*\n\n';
    }

    markdown += '\n---\n';
    markdown += '\n*此評論由 Jira CRM 擴充自動產生*\n';

    return markdown;
  }

  // 從聯絡人資料中提取主要聯絡人（只取第一個）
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
      // 如果資料包在 data 屬性中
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

  // 從客製分類 ID 中提取中文部分
  // 輸入格式： "9 M2002 薪資報表" 或 "36 M2002-E 薪資袋"
  // 輸出： "薪資報表" 或 "薪資袋"
  extractChineseFromClassId(classId) {
    if (!classId || typeof classId !== 'string') {
      return '';
    }
    
    // 移除開頭的數字和空格，保留中文部分
    // 格式可能是： "9 M2002 薪資報表" 或 "36 M2002-E 薪資袋"
    // 使用正則表達式匹配：開頭可能有數字、空格、英文字母、連字號、空格，然後是中文
    const match = classId.match(/[\d\sA-Za-z\-]+\s+(.+)$/);
    if (match && match[1]) {
      return match[1].trim();
    }
    
    // 如果格式不符合預期，嘗試直接提取中文字元
    const chineseMatch = classId.match(/[\u4e00-\u9fa5]+/g);
    if (chineseMatch && chineseMatch.length > 0) {
      return chineseMatch.join('');
    }
    
    // 如果都沒有匹配到，返回原字串
    return classId.trim();
  }

  // 從客製紀錄中提取客製程式清單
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
