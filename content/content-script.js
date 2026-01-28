// Content Script - 注入到 Jira 頁面
(function() {
  'use strict';
  
  // 建立專用的日誌函數，避免被 Jira 錯誤訊息淹沒
  const log = (...args) => {
    console.log('%c[Jira CRM]', 'background: #0052CC; color: white; padding: 2px 6px; border-radius: 3px; font-weight: bold;', ...args);
  };
  
  const error = (...args) => {
    console.error('%c[Jira CRM ERROR]', 'background: #DE350B; color: white; padding: 2px 6px; border-radius: 3px; font-weight: bold;', ...args);
  };
  
  // Debug log 函數：同時輸出到 console 和儲存到 chrome.storage
  const debugLog = async (location, message, data, hypothesisId) => {
    const logEntry = {
      location,
      message,
      data,
      hypothesisId,
      timestamp: Date.now(),
      sessionId: 'debug-session',
      runId: 'run1'
    };
    // 輸出到 console
    console.log('%c[DEBUG]', 'background: #36B37E; color: white; padding: 2px 6px; border-radius: 3px; font-weight: bold;', logEntry);
    // 儲存到 chrome.storage.local
    try {
      const result = await chrome.storage.local.get('debugLogs');
      const logs = result.debugLogs || [];
      logs.push(logEntry);
      // 只保留最近 100 筆 log
      if (logs.length > 100) {
        logs.shift();
      }
      await chrome.storage.local.set({ debugLogs: logs });
    } catch (err) {
      console.error('Failed to save debug log:', err);
    }
  };

  // 安全地取得擴充資源 URL（處理 Dashboard 模式下的 iframe 環境）
  function getExtensionURL(path) {
    try {
      // 優先使用當前視窗的 chrome.runtime
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
        return chrome.runtime.getURL(path);
      }
      
      // 如果在 iframe 中，嘗試從父視窗取得（Dashboard 模式）
      if (window.parent && window.parent !== window) {
        try {
          if (window.parent.chrome && window.parent.chrome.runtime && window.parent.chrome.runtime.getURL) {
            return window.parent.chrome.runtime.getURL(path);
          }
        } catch (e) {
          log('無法從父視窗取得 chrome.runtime（跨域限制）:', e);
        }
      }
      
      // 嘗試從 top 視窗取得
      if (window.top && window.top !== window) {
        try {
          if (window.top.chrome && window.top.chrome.runtime && window.top.chrome.runtime.getURL) {
            return window.top.chrome.runtime.getURL(path);
          }
        } catch (e) {
          log('無法從 top 視窗取得 chrome.runtime（跨域限制）:', e);
        }
      }
      
      // 如果都無法取得，使用備用方案（返回原始路徑，可能無法正常顯示）
      log('⚠️ 無法取得 chrome.runtime，使用備用路徑:', path);
      return path;
    } catch (err) {
      error('取得擴充資源 URL 時發生錯誤:', err);
      // 返回原始路徑作為備用
      return path;
    }
  }

  // 檢查是否為 Issue 頁面
  function isIssuePage() {
    // Jira 有多種 URL 格式：
    // 1. /browse/ISSUE-KEY (傳統格式)
    // 2. /jira/software/.../selectedIssue=ISSUE-KEY (新版格式/Dashboard)
    // 3. URL 參數中包含 selectedIssue
    // 4. Dashboard modal/側邊欄開啟的 Issue
    let pathname = '';
    let search = '';
    let hash = '';
    try {
      pathname = window.location?.pathname || '';
      search = window.location?.search || '';
      hash = window.location?.hash || '';
    } catch (err) {
      log('取得 URL 資訊時發生錯誤（已忽略）:', err);
      return false; // 如果無法取得 URL 資訊，預設為非 Issue 頁面
    }
    
    // 檢查是否為 Dashboard 模式
    const isDashboardMode = pathname.includes('/boards/') || pathname.includes('/jira/software/');
    
    // 在 Dashboard 模式下，如果 URL 包含 selectedIssue 參數，立即返回 true（不等待 modal 完全載入）
    if (isDashboardMode && (search.includes('selectedIssue=') || hash.includes('selectedIssue='))) {
      log('Dashboard 模式：URL 包含 selectedIssue 參數，立即返回 true');
      return true;
    }
    
    // 檢查 URL 格式（包含 Dashboard 頁面）
    const isUrlMatch = pathname.includes('/browse/') || 
                       search.includes('selectedIssue=') || 
                       hash.includes('selectedIssue=') ||
                       // Dashboard 頁面（即使沒有 selectedIssue，也可能有 Issue modal）
                       isDashboardMode;
    
    if (isUrlMatch) {
      // 如果是 Dashboard 頁面，更積極地檢查 Issue modal
      if (isDashboardMode) {
        // 優先檢查 URL 參數（最快）
        if (search.includes('selectedIssue=') || hash.includes('selectedIssue=')) {
          log('Dashboard 模式：URL 包含 selectedIssue，返回 true');
          return true;
        }
        
        // 檢查是否有 Issue modal/側邊欄（使用多種選擇器）
        const hasIssueModal = document.querySelector('[data-testid*="issue-view"], [data-testid*="issue.views"], [role="dialog"], .issue-view') ||
                             document.querySelector('[role="dialog"] [data-testid*="issue"]') ||
                             document.querySelector('[data-testid*="issue-header"]');
        
        if (hasIssueModal) {
          log('Dashboard 模式：偵測到 Issue modal/側邊欄');
          return true;
        }
        
        // 檢查 dialog 內是否有 Issue 相關元素
        const dialogs = document.querySelectorAll('[role="dialog"]');
        for (const dialog of dialogs) {
          const hasIssueContent = dialog.querySelector('[data-testid*="issue"]') ||
                                 dialog.textContent?.match(/[A-Z]+-\d+/);
          if (hasIssueContent) {
            log('Dashboard 模式：dialog 內包含 Issue 內容');
            return true;
          }
        }
      }
      return true;
    }
    
    // 檢查 Dashboard modal/側邊欄中的 Issue
    const issueModalSelectors = [
      '[data-testid*="issue-view"]',
      '[data-testid*="issue.views"]',
      '[role="dialog"]',
      '.issue-view',
      '.jira-issue-view'
    ];
    
    for (const selector of issueModalSelectors) {
      const element = document.querySelector(selector);
      if (element) {
        // 檢查是否包含 Issue Key 格式的內容
        const issueKeyMatch = element.textContent?.match(/[A-Z]+-\d+/);
        // 或者檢查是否包含 Issue 相關的 data-testid
        const hasIssueTestId = element.querySelector('[data-testid*="issue"]');
        if (issueKeyMatch || hasIssueTestId) {
          log('偵測到 Dashboard modal/側邊欄中的 Issue');
          return true;
        }
      }
    }
    
    // 最後檢查：頁面中是否有 Issue 相關元素且包含 Issue Key
    const issueElements = document.querySelectorAll('[data-testid*="issue"]');
    for (const el of issueElements) {
      const text = el.textContent || '';
      if (text.match(/[A-Z]+-\d+/)) {
        return true;
      }
    }
    
    return false;
  }

  // 取得 Issue Key
  function getIssueKey() {
    try {
      // 方法 1: 從 URL pathname 取得 (傳統格式)
      if (window.location?.pathname) {
        let urlMatch = window.location.pathname.match(/\/browse\/([A-Z]+-\d+)/);
        if (urlMatch) {
          return urlMatch[1];
        }
      }
      
      // 方法 2: 從 URL 參數取得 (新版格式/Dashboard)
      if (window.location?.search) {
        const searchParams = new URLSearchParams(window.location.search);
        const selectedIssue = searchParams.get('selectedIssue');
        if (selectedIssue) {
          return selectedIssue;
        }
      }
      
      // 方法 3: 從 hash 取得
      if (window.location?.hash) {
        const hashMatch = window.location.hash.match(/selectedIssue=([A-Z]+-\d+)/);
        if (hashMatch) {
          return hashMatch[1];
        }
      }
    } catch (err) {
      log('取得 Issue Key 時發生錯誤（已忽略）:', err);
      // 繼續執行其他方法
    }
    
    // 方法 4: 從 Dashboard modal/側邊欄中取得
    const issueModalSelectors = [
      '[data-testid*="issue-key"]',
      '[data-testid*="issue.views"]',
      'h1, h2, h3'
    ];
    
    for (const selector of issueModalSelectors) {
      const elements = document.querySelectorAll(selector);
      for (const el of elements) {
        const text = el.textContent || '';
        const match = text.match(/([A-Z]+-\d+)/);
        if (match) {
          log('從頁面元素取得 Issue Key:', match[1]);
          return match[1];
        }
      }
    }
    
    return null;
  }

  // 取得 Issue 標題
  function getIssueTitle() {
    // 嘗試多種選擇器以適應不同 Jira 版本
    const selectors = [
      'h1[data-testid="issue.views.issue-base.foundation.summary.heading"]',
      'h1[data-test-id="issue.views.issue-base.foundation.summary.heading"]',
      'h1#summary-val',
      'h1',
      '[data-testid="issue.views.issue-base.foundation.summary.heading"]'
    ];

    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element && element.textContent.trim()) {
        return element.textContent.trim();
      }
    }
    return null;
  }

  // 取得 customfield_12722 欄位值
  async function getCustomField12722() {
    const fieldId = 'customfield_12722';
    
    // 過濾 label 文字的函數
    function filterLabelText(text) {
      if (!text) return null;
      
      // 移除常見的 label 文字前綴
      const labelPatterns = [
        /^客戶名稱\s*/,
        /^客戶\s*/,
        /^Customer\s*/i,
        /^Company\s*/i
      ];
      
      let filtered = text.trim();
      for (const pattern of labelPatterns) {
        filtered = filtered.replace(pattern, '');
      }
      
      return filtered.trim() || null;
    }
    
    // 提取純值部分（如果包含 label）
    function extractPureValue(text) {
      if (!text) return null;
      
      // 如果包含 "客戶名稱" 等 label，嘗試提取後面的值
      // 例如："客戶名稱24862506 臺灣飛機維修" -> "24862506 臺灣飛機維修"
      const match = text.match(/(?:客戶名稱|客戶|Customer|Company)[\s:：]*(\d{8}\s+.+)$/i);
      if (match) {
        return match[1].trim();
      }
      
      // 如果開頭是統編格式（8位數字），直接返回
      const taxIdMatch = text.match(/^(\d{8}\s+.+)$/);
      if (taxIdMatch) {
        return taxIdMatch[1].trim();
      }
      
      return filterLabelText(text);
    }
    
    // 嘗試多種選擇器來找到欄位（優先順序：data-testid > data-field-id > id > name）
    const selectors = [
      // 優先：使用 data-testid 和 data-field-id（最可靠）
      `[data-testid*="${fieldId}"][data-testid*="value"], [data-testid*="${fieldId}"][data-testid*="field"]`,
      `[data-field-id="${fieldId}"]`,
      `[data-testid*="${fieldId}"]:not(label):not([class*="label"]):not([class*="Label"])`,
      // 次優先：直接 ID 和 name
      `#${fieldId}`,
      `[name="${fieldId}"]`,
      // 透過 label 尋找（但優先找值元素，不是 label 本身）
      (() => {
        const labels = document.querySelectorAll('label');
        for (const label of labels) {
          const forAttr = label.getAttribute('for');
          if (forAttr && forAttr.includes(fieldId)) {
            // 優先找 data-testid 和 data-field-id
            const field = document.querySelector(`[data-testid*="${fieldId}"][data-testid*="value"]`) ||
                         document.querySelector(`[data-field-id="${fieldId}"]`) ||
                         document.getElementById(forAttr) || 
                         document.querySelector(`[data-testid="${forAttr}"]`);
            if (field && field.tagName !== 'LABEL') return field;
          }
        }
        return null;
      })(),
      // 透過文字內容尋找（如果 label 包含「客戶名稱」）
      (() => {
        const labels = document.querySelectorAll('label, [class*="label"], [class*="Label"]');
        for (const label of labels) {
          const text = label.textContent || '';
          if (text.includes('客戶名稱') || text.includes('客戶')) {
            const forAttr = label.getAttribute('for');
            if (forAttr) {
              // 優先找值元素
              const field = document.querySelector(`[data-testid*="${fieldId}"][data-testid*="value"]`) ||
                           document.querySelector(`[data-field-id="${fieldId}"]`) ||
                           document.getElementById(forAttr) || 
                           document.querySelector(`[data-testid="${forAttr}"]`);
              if (field && field.tagName !== 'LABEL') return field;
            }
            // 嘗試在同一個容器中尋找值元素（排除 label）
            const container = label.closest('[data-testid], [class*="field"], [class*="Field"]');
            if (container) {
              const field = container.querySelector(`[data-testid*="${fieldId}"][data-testid*="value"]:not(label), [data-field-id="${fieldId}"]:not(label)`);
              if (field) return field;
            }
          }
        }
        return null;
      })()
    ];
    
    for (const selector of selectors) {
      let element;
      if (typeof selector === 'function') {
        element = selector();
      } else {
        element = document.querySelector(selector);
      }
      
      if (element) {
        // 確保不是 label 元素本身
        if (element.tagName === 'LABEL' || element.classList.contains('label') || element.classList.contains('Label')) {
          continue;
        }
        
        // 嘗試取得欄位值（多種方式）
        let value = null;
        
        // 方式 1: value 屬性（編輯模式，最優先）
        if (element.value) {
          value = element.value.trim();
        }
        
        // 方式 2: textContent（讀取模式）
        if (!value) {
          value = element.textContent?.trim();
        }
        
        // 方式 3: title 屬性
        if (!value && element.title) {
          value = element.title.trim();
        }
        
        // 方式 4: aria-label
        if (!value && element.getAttribute('aria-label')) {
          value = element.getAttribute('aria-label').trim();
        }
        
        // 方式 5: 如果是 select 或 input，取得選中的選項文字
        if (!value && (element.tagName === 'SELECT' || element.tagName === 'INPUT')) {
          if (element.selectedOptions && element.selectedOptions.length > 0) {
            value = element.selectedOptions[0].textContent?.trim();
          } else if (element.options && element.selectedIndex >= 0) {
            value = element.options[element.selectedIndex].textContent?.trim();
          }
        }
        
        // 方式 6: 如果是自訂欄位，嘗試從 data 屬性取得
        if (!value && element.dataset) {
          value = element.dataset.value || element.dataset.selectedValue;
        }
        
        if (value) {
          // 過濾掉 label 文字
          const filteredValue = extractPureValue(value);
          if (filteredValue && filteredValue !== value) {
            log('過濾 label 文字前:', value, '過濾後:', filteredValue);
            return filteredValue;
          } else if (filteredValue) {
            log('找到 customfield_12722 欄位值:', filteredValue);
            return filteredValue;
          }
        }
      }
    }
    
    log('未找到 customfield_12722 欄位值');
    return null;
  }

  // 從標題匹配公司名稱（從已儲存的公司統編資訊列表中匹配）
  async function matchCompanyFromTitle(title) {
    if (!title) {
      return null;
    }
    
    try {
      // 從 chrome.storage.local 取得已儲存的公司統編資訊
      const data = await chrome.storage.local.get('customerFieldData');
      
      if (!data.customerFieldData || !data.customerFieldData.options) {
        log('未找到已儲存的公司統編資訊');
        return null;
      }
      
      const options = data.customerFieldData.options;
      log('開始從標題匹配公司名稱，標題:', title, '選項數量:', options.length);
      
      // 遍歷所有選項，檢查標題中是否包含公司名稱
      for (const option of options) {
        // 選項格式可能是 "統編 公司名稱" 或只有公司名稱
        const optionValue = option.value || '';
        
        // 提取公司名稱（移除統編部分）
        let companyName = optionValue;
        const taxIdMatch = optionValue.match(/^(\d{8})\s+(.+)$/);
        if (taxIdMatch) {
          companyName = taxIdMatch[2].trim();
        }
        
        // 檢查標題中是否包含公司名稱（部分匹配）
        if (companyName && title.includes(companyName)) {
          // 提取統編
          let taxId = null;
          if (taxIdMatch) {
            taxId = taxIdMatch[1];
          } else if (option.taxId) {
            taxId = option.taxId;
          } else if (option.hasTaxId && option.taxId) {
            taxId = option.taxId;
          }
          
          if (taxId && taxId !== '00000000') {
            log('找到匹配的公司:', companyName, '統編:', taxId);
            return {
              companyName: companyName,
              taxId: taxId,
              fullValue: optionValue
            };
          }
        }
      }
      
      log('未找到匹配的公司名稱');
      return null;
    } catch (error) {
      error('從標題匹配公司名稱時發生錯誤:', error);
      return null;
    }
  }

  // 取得公司欄位值
  async function getCompanyField(companyFieldId) {
    if (!companyFieldId) {
      // 嘗試自動偵測公司欄位
      const companyLabels = ['公司', 'Company', '客戶', 'Customer', '客戶名稱'];
      for (const label of companyLabels) {
        const labelElement = document.querySelector(`label:contains("${label}")`);
        if (labelElement) {
          const fieldId = labelElement.getAttribute('for') || 
                         labelElement.closest('[data-testid]')?.getAttribute('data-testid');
          if (fieldId) {
            const valueElement = document.querySelector(`[data-testid="${fieldId}"]`) ||
                                document.querySelector(`#${fieldId}`);
            if (valueElement) {
              return valueElement.textContent.trim();
            }
          }
        }
      }
      return null;
    }

    // 使用指定的欄位 ID
    const selectors = [
      `[data-testid*="${companyFieldId}"]`,
      `#${companyFieldId}`,
      `[name="${companyFieldId}"]`,
      `[data-field-id="${companyFieldId}"]`
    ];

    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element) {
        const value = element.textContent?.trim() || 
                     element.value?.trim() || 
                     element.getAttribute('title')?.trim();
        if (value) {
          return value;
        }
      }
    }

    return null;
  }

  // 尋找 "copy link" 按鈕及其父容器
  function findCopyLinkButton() {
    // 嘗試多種選擇器來找到 copy link 按鈕
    const selectors = [
      // 常見的 copy link 按鈕選擇器
      'button[aria-label*="Copy"][aria-label*="link"]',
      'button[aria-label*="Copy"][aria-label*="Link"]',
      'button[aria-label*="copy"][aria-label*="link"]',
      'button[aria-label*="連結"]',
      'button[aria-label*="link"]',
      'button[aria-label*="Link"]',
      '[data-testid*="copy-link"]',
      '[data-testid*="copyLink"]',
      '[data-testid*="copy"][data-testid*="link"]',
      // 透過圖示尋找（通常 copy link 會有特定的圖示）
      'button:has(svg[aria-label*="copy"]):has(svg[aria-label*="link"])',
      // 透過文字內容尋找
      (() => {
        const buttons = document.querySelectorAll('button');
        for (const btn of buttons) {
          const ariaLabel = (btn.getAttribute('aria-label') || '').toLowerCase();
          const text = (btn.textContent || '').toLowerCase();
          // 更精確的匹配：必須同時包含 copy 和 link
          if ((ariaLabel.includes('copy') && ariaLabel.includes('link')) ||
              (text.includes('copy') && text.includes('link'))) {
            return btn;
          }
        }
        return null;
      })()
    ];

    for (const selector of selectors) {
      let button;
      if (typeof selector === 'function') {
        button = selector();
      } else {
        button = document.querySelector(selector);
      }
      
      if (button) {
        log('找到 copy link 按鈕:', button);
        // 返回按鈕和其父容器
        return {
          button: button,
          parent: button.parentElement
        };
      }
    }

    log('未找到 copy link 按鈕');
    return null;
  }
  
  // 尋找 Issue 標題列的操作按鈕區域（一般 Issue 頁面）
  function findIssueHeaderActions() {
    // 優先尋找標題列的操作按鈕區域
    const actionSelectors = [
      '[data-testid*="issue-header-actions"]',
      '[data-testid*="issue-header"] [data-testid*="actions"]',
      '[data-testid*="issue-header"] [class*="Actions"]',
      '[data-testid*="issue-header"] [class*="actions"]',
      // JIRA 常見的標題列結構
      '[data-testid*="issue.views.issue-base.foundation.summary"] [data-testid*="actions"]',
      '[data-testid*="issue.views.issue-base.foundation.summary"] [class*="Actions"]',
      // 標題列容器本身（如果找不到操作區域）
      '[data-testid*="issue-header"]',
      '[data-testid*="issue.views.issue-base.foundation.summary"]'
    ];
    
    for (const selector of actionSelectors) {
      const element = document.querySelector(selector);
      if (element) {
        // 檢查是否為操作按鈕區域（包含按鈕元素）
        const hasButtons = element.querySelector('button, [role="button"]');
        if (hasButtons || selector.includes('actions') || selector.includes('Actions')) {
          log('找到 Issue 標題列操作區域:', element);
          return element;
        }
        // 如果找到標題列容器，檢查是否有子元素包含操作按鈕
        const actionArea = element.querySelector('[data-testid*="actions"], [class*="Actions"], button, [role="button"]');
        if (actionArea) {
          log('在標題列容器中找到操作區域:', actionArea);
          return actionArea;
        }
        // 如果找不到操作區域，返回標題列容器本身
        log('找到 Issue 標題列容器:', element);
        return element;
      }
    }
    
    return null;
  }

  // 尋找 Modal 標題列（Dashboard 浮動視窗）
  function findModalHeader() {
    // 尋找 modal/dialog 元素
    const modalSelectors = [
      '[role="dialog"]',
      '[data-testid*="issue-view"]',
      '[data-testid*="issue.views"]',
      '.jira-dialog',
      '.modal',
      '[class*="Modal"]',
      '[class*="Dialog"]'
    ];
    
    for (const selector of modalSelectors) {
      const modal = document.querySelector(selector);
      if (modal) {
        // 在 modal 中尋找標題列（header）
        const headerSelectors = [
          '[data-testid*="issue-header"]',
          '[data-testid*="header"]',
          'header',
          '.header',
          '[class*="Header"]',
          '[class*="header"]',
          // JIRA 常見的標題列結構
          '[data-testid*="issue.views.issue-base.foundation.summary"]',
          '[data-testid*="issue-view-header"]'
        ];
        
        for (const headerSelector of headerSelectors) {
          const header = modal.querySelector(headerSelector);
          if (header) {
            // 在標題列中尋找操作按鈕區域
            const actionArea = header.querySelector('[data-testid*="actions"], [data-testid*="header-actions"], .header-actions, .action-buttons, [class*="Actions"]');
            if (actionArea) {
              log('找到 Modal 標題列操作區域:', actionArea);
              return actionArea;
            }
            // 如果找不到操作區域，返回標題列本身
            log('找到 Modal 標題列:', header);
            return header;
          }
        }
        
        // 如果找不到標題列，嘗試在 modal 頂部尋找操作按鈕區域
        const topActionArea = modal.querySelector('[data-testid*="header-actions"], [data-testid*="actions"]:first-child, .header-actions:first-child');
        if (topActionArea) {
          log('找到 Modal 頂部操作區域:', topActionArea);
          return topActionArea;
        }
      }
    }
    
    return null;
  }

  // 尋找頂部工具欄（標題上方的麵包屑/父連結區域）- 參考 Jira Fast Copy 的方式
  function findTopToolbar() {
    log('🔍 開始尋找頂部工具欄（麵包屑容器）...');
    
    // 優先尋找包含 "Add parent" 或 Issue Key 的麵包屑容器
    // 參考：CONTAINER_SELECTOR = '[data-testid="issue.views.issue-base.foundation.breadcrumbs.breadcrumb-current-issue-container"]'
    const containerSelector = '[data-testid="issue.views.issue-base.foundation.breadcrumbs.breadcrumb-current-issue-container"]';
    const breadcrumbContainer = document.querySelector(containerSelector);
    
    if (breadcrumbContainer) {
      log('✅ 找到麵包屑容器（breadcrumb-current-issue-container）:', breadcrumbContainer);
      log('容器資訊:', {
        tagName: breadcrumbContainer.tagName,
        className: breadcrumbContainer.className,
        childrenCount: breadcrumbContainer.children.length,
        textContent: breadcrumbContainer.textContent?.substring(0, 100)
      });
      return breadcrumbContainer;
    } else {
      log('❌ 未找到主要容器選擇器:', containerSelector);
    }
    
    // 備用選擇器：尋找包含麵包屑的區域
    log('嘗試備用選擇器...');
    const fallbackSelectors = [
      '[data-testid*="issue.views.issue-base.foundation.breadcrumbs"]',
      '[data-testid*="breadcrumb"]',
      // 尋找包含 "Add parent" 文字的元素，然後找到其容器
      (() => {
        log('搜尋包含 "Add parent" 的元素...');
        const elements = document.querySelectorAll('*');
        for (const el of elements) {
          const text = el.textContent || '';
          if (text.includes('Add parent') || el.querySelector('[aria-label*="parent"], [aria-label*="Parent"]')) {
            // 找到包含父連結的元素，返回其父容器
            const container = el.closest('[data-testid*="breadcrumb"], [data-testid*="issue-header"], [class*="breadcrumb"], [class*="Breadcrumb"]');
            if (container) {
              log('✅ 找到包含父連結的容器:', container);
              log('容器資訊:', {
                tagName: container.tagName,
                className: container.className,
                dataTestId: container.getAttribute('data-testid')
              });
              return container;
            }
          }
        }
        log('❌ 未找到包含 "Add parent" 的元素');
        return null;
      })()
    ];
    
    for (const selector of fallbackSelectors) {
      let element;
      if (typeof selector === 'function') {
        element = selector();
      } else {
        log('嘗試選擇器:', selector);
        element = document.querySelector(selector);
      }
      
      if (element) {
        log('✅ 找到備用容器:', element);
        log('容器資訊:', {
          tagName: element.tagName,
          className: element.className,
          dataTestId: element.getAttribute('data-testid')
        });
        return element;
      } else {
        log('❌ 選擇器未找到元素:', typeof selector === 'function' ? 'function' : selector);
      }
    }
    
    log('❌ 所有選擇器都未找到容器');
    return null;
  }

  // 尋找右側欄位的操作按鈕區域（作為備用位置）
  function findRightSidebarActionArea() {
    // 尋找右側欄位區域
    const rightSidebarSelectors = [
      '[data-testid*="issue-view-layout.right-column"]',
      '[data-testid*="issue.views.issue-base.right-column"]',
      '[data-testid*="right-column"]',
      '[role="complementary"]',
      'aside'
    ];
    
    for (const selector of rightSidebarSelectors) {
      const sidebar = document.querySelector(selector);
      if (sidebar) {
        // 在右側欄位中尋找操作按鈕區域（通常在頂部）
        const actionArea = sidebar.querySelector('[data-testid*="header"], [data-testid*="actions"], .header-actions, .action-buttons');
        if (actionArea) {
          log('找到右側欄位操作區域:', actionArea);
          return actionArea;
        }
        // 如果找不到特定的操作區域，返回側邊欄本身
        return sidebar;
      }
    }
    
    return null;
  }

  // 建立查詢按鈕
  async function createQueryButton() {
    log('開始建立按鈕...');
    
    // 檢查按鈕顯示設定
    const enabled = await getButtonEnabledSetting();
    if (!enabled) {
      log('按鈕顯示設定為關閉，跳過建立按鈕');
      // 如果按鈕已存在，移除它
      const existingBtn = document.getElementById('jira-crm-query-btn');
      if (existingBtn) {
        existingBtn.remove();
      }
      return;
    }
    
    // 檢查按鈕是否已存在
    const existingBtn = document.getElementById('jira-crm-query-btn');
    if (existingBtn && existingBtn.parentElement && document.contains(existingBtn)) {
      // 檢查按鈕是否在正確的位置（優先檢查頂部工具欄）
      const topToolbar = findTopToolbar();
      const issueHeaderActions = findIssueHeaderActions();
      const modalHeader = findModalHeader();
      
      // 優先檢查是否在頂部工具欄（最優先位置）
      if (topToolbar && topToolbar.contains(existingBtn)) {
        log('✅ 按鈕已存在且在頂部工具欄（正確位置），跳過建立');
        return;
      }
      
      const isInCorrectPosition = (
        (topToolbar && topToolbar.contains(existingBtn)) ||
        (issueHeaderActions && issueHeaderActions.contains(existingBtn)) ||
        (modalHeader && modalHeader.contains(existingBtn))
      );
      
      if (isInCorrectPosition && !topToolbar) {
        // 如果不在頂部工具欄，但頂部工具欄存在，則移動到頂部工具欄
        if (topToolbar) {
          log('⚠️ 按鈕不在頂部工具欄，移動到頂部工具欄');
          existingBtn.remove();
        } else {
          log('✅ 按鈕已存在且在正確位置，跳過建立');
          return;
        }
      } else if (!isInCorrectPosition) {
        log('⚠️ 按鈕已存在但不在正確位置，將重新建立');
        existingBtn.remove();
      }
    }

    // 如果按鈕存在但不在 DOM 中，移除舊的引用
    if (existingBtn && (!existingBtn.parentElement || !document.contains(existingBtn))) {
      log('移除舊的按鈕引用');
      existingBtn.remove();
    }

    const button = document.createElement('button');
    button.id = 'jira-crm-query-btn';
    button.className = 'jira-crm-btn';
    button.innerHTML = '<img src="' + getExtensionURL('icons/icon48.png') + '" alt="查詢 CRM 資料" class="btn-icon-img">';
    button.setAttribute('aria-label', '查詢 CRM 資料');
    button.setAttribute('title', '查詢 CRM 資料');

    // 檢查是否為 Dashboard 模式（添加錯誤處理避免載入時出錯）
    let isDashboardMode = false;
    try {
      if (window.location && window.location.pathname) {
        isDashboardMode = window.location.pathname.includes('/boards/') || 
                         window.location.pathname.includes('/jira/software/');
      }
    } catch (err) {
      log('檢查 Dashboard 模式時發生錯誤（已忽略）:', err);
      isDashboardMode = false; // 預設為非 Dashboard 模式
    }
    
    let inserted = false;
    let isFixedPosition = false; // 標記是否使用固定位置
    
    // 優先嘗試插入到頂部工具欄（麵包屑區域的最右側）
    log('尋找頂部工具欄（麵包屑區域）...');
    const topToolbar = findTopToolbar();
    if (topToolbar) {
      log('找到頂部工具欄，準備插入按鈕到最右側:', topToolbar);
      log('容器元素:', topToolbar);
      log('容器子元素數量:', topToolbar.children.length);
      
      // 確保容器使用 flexbox，並設定為並排顯示，右對齊
      const containerStyle = window.getComputedStyle(topToolbar);
      if (containerStyle.display !== 'flex' && containerStyle.display !== 'inline-flex') {
        topToolbar.style.display = 'flex';
        topToolbar.style.alignItems = 'center';
        topToolbar.style.justifyContent = 'space-between';
        topToolbar.style.gap = '8px';
        log('設定容器為 flexbox，justifyContent: space-between');
      } else {
        // 如果已經是 flex，確保使用 space-between 或 flex-end
        const currentJustify = containerStyle.justifyContent;
        if (currentJustify !== 'space-between' && currentJustify !== 'flex-end') {
          topToolbar.style.justifyContent = 'space-between';
          log('更新容器 justifyContent 為 space-between');
        } else {
          log('容器已經是 flex，justifyContent:', currentJustify);
        }
      }
      
      // 確保按鈕樣式與工具欄其他按鈕一致
      button.style.marginLeft = 'auto'; // 使用 auto margin 推到最右側
      button.style.marginRight = '0';
      button.style.height = '32px';
      button.style.width = '32px';
      button.style.display = 'inline-flex';
      button.style.alignItems = 'center';
      button.style.justifyContent = 'center';
      button.style.flexShrink = '0'; // 防止按鈕被壓縮
      
      // 插入到容器的最右側（appendChild 會自動放在最後）
      topToolbar.appendChild(button);
      inserted = true;
      log('✅ 按鈕已插入到頂部工具欄最右側，按鈕 ID:', button.id);
      log('按鈕父元素:', button.parentElement);
    } else {
      log('❌ 未找到頂部工具欄（麵包屑容器）');
    }
    
    // 如果頂部工具欄找不到，嘗試標題列的操作按鈕區域
    if (!inserted) {
      log('尋找 Issue 標題列操作區域...');
      const issueHeaderActions = findIssueHeaderActions();
      
      if (issueHeaderActions) {
        log('找到 Issue 標題列操作區域，插入按鈕:', issueHeaderActions);
        
        // 確保容器使用 flexbox，並設定為右對齊
        const containerStyle = window.getComputedStyle(issueHeaderActions);
        if (containerStyle.display !== 'flex' && containerStyle.display !== 'inline-flex') {
          issueHeaderActions.style.display = 'flex';
          issueHeaderActions.style.alignItems = 'center';
          issueHeaderActions.style.justifyContent = 'flex-end';
          issueHeaderActions.style.gap = '8px';
        } else {
          // 如果已經是 flex，確保右對齊
          issueHeaderActions.style.justifyContent = 'flex-end';
        }
        
        // 插入到標題列最右側
        issueHeaderActions.appendChild(button);
        inserted = true;
        log('按鈕已插入到 Issue 標題列最右側');
      }
    }
    
    // Dashboard 模式：如果一般方法沒找到，嘗試尋找 Modal 標題列
    if (!inserted && isDashboardMode) {
      log('Dashboard 模式：尋找 Modal 標題列...');
      
      // 優先尋找 modal/dialog
      const modalSelectors = [
        '[role="dialog"]',
        '[data-testid*="issue-view"]',
        '[data-testid*="issue.views"]'
      ];
      
      let modal = null;
      for (const selector of modalSelectors) {
        modal = document.querySelector(selector);
        if (modal) {
          log('Dashboard 模式：找到 modal:', selector);
          break;
        }
      }
      
      if (modal) {
        // 嘗試尋找 modal header
        const modalHeader = findModalHeader();
        
        if (modalHeader) {
          log('找到 Modal 標題列，插入按鈕:', modalHeader);
          
          // 確保容器使用 flexbox
          const containerStyle = window.getComputedStyle(modalHeader);
          if (containerStyle.display !== 'flex' && containerStyle.display !== 'inline-flex') {
            modalHeader.style.display = 'flex';
            modalHeader.style.alignItems = 'center';
            modalHeader.style.justifyContent = 'flex-end';
            modalHeader.style.gap = '8px';
          } else {
            modalHeader.style.justifyContent = 'flex-end';
          }
          
          // 插入到標題列最右側
          modalHeader.appendChild(button);
          inserted = true;
          log('按鈕已插入到 Modal 標題列最右側');
        } else {
          // 如果找不到 header，嘗試在 modal 頂部插入
          log('找不到 Modal 標題列，嘗試在 modal 頂部插入...');
          
          // 尋找 modal 內的操作區域
          const actionArea = modal.querySelector('[data-testid*="header-actions"], [data-testid*="actions"], .header-actions, .action-buttons, [class*="Actions"]');
          
          if (actionArea) {
            log('找到 Modal 操作區域，插入按鈕:', actionArea);
            
            // 確保容器使用 flexbox
            const containerStyle = window.getComputedStyle(actionArea);
            if (containerStyle.display !== 'flex' && containerStyle.display !== 'inline-flex') {
              actionArea.style.display = 'flex';
              actionArea.style.alignItems = 'center';
              actionArea.style.justifyContent = 'flex-end';
              actionArea.style.gap = '8px';
            } else {
              actionArea.style.justifyContent = 'flex-end';
            }
            
            actionArea.appendChild(button);
            inserted = true;
            log('按鈕已插入到 Modal 操作區域');
          } else {
            // 如果還是找不到，先插入到固定位置，等待 header 出現
            log('Dashboard 模式：找不到合適的插入位置，先插入到固定位置');
            button.style.position = 'fixed';
            button.style.top = '80px';
            button.style.right = '20px';
            button.style.zIndex = '10000';
            button.style.marginLeft = '0';
            button.style.marginRight = '0';
            document.body.appendChild(button);
            inserted = true;
            isFixedPosition = true;
            log('按鈕已插入到固定位置，將等待 Modal header 出現後移動');
          }
        }
      } else {
        // 如果連 modal 都找不到，插入到固定位置
        log('Dashboard 模式：找不到 modal，插入到固定位置');
        button.style.position = 'fixed';
        button.style.top = '80px';
        button.style.right = '20px';
        button.style.zIndex = '10000';
        button.style.marginLeft = '0';
        button.style.marginRight = '0';
        document.body.appendChild(button);
        inserted = true;
        isFixedPosition = true;
        log('按鈕已插入到固定位置，將等待 Modal 出現後移動');
      }
    }
    
    // 如果還是找不到，嘗試尋找右側欄位操作區域（備用方案）
    if (!inserted) {
      log('未找到標題列操作區域，嘗試尋找右側欄位操作區域...');
      const rightSidebarActionArea = findRightSidebarActionArea();
      
      if (rightSidebarActionArea) {
        log('找到右側欄位操作區域，插入按鈕:', rightSidebarActionArea);
        
        // 確保容器使用 flexbox
        const containerStyle = window.getComputedStyle(rightSidebarActionArea);
        if (containerStyle.display !== 'flex' && containerStyle.display !== 'inline-flex') {
          rightSidebarActionArea.style.display = 'flex';
          rightSidebarActionArea.style.alignItems = 'center';
          rightSidebarActionArea.style.gap = '8px';
        }
        
        // 插入到容器開頭
        if (rightSidebarActionArea.firstChild) {
          rightSidebarActionArea.insertBefore(button, rightSidebarActionArea.firstChild);
        } else {
          rightSidebarActionArea.appendChild(button);
        }
        
        inserted = true;
      }
    }

    // 如果還是找不到，使用固定位置（立即插入，不等頁面載入）
    if (!inserted) {
      log('使用固定位置（右上角）- 立即插入');
      button.style.position = 'fixed';
      button.style.top = '80px';
      button.style.right = '20px';
      button.style.zIndex = '10000';
      button.style.marginLeft = '0';
      button.style.marginRight = '0';
      document.body.appendChild(button);
      inserted = true;
      isFixedPosition = true;
      log('✅ 按鈕已插入到固定位置，將監聽頂部工具欄出現並自動移動');
    }

    // 綁定點擊事件
    button.addEventListener('click', handleQueryClick);
    
    // 驗證按鈕已正確插入
    if (inserted) {
      // 檢查按鈕是否真的在 DOM 中
      setTimeout(() => {
        const verifyBtn = document.getElementById('jira-crm-query-btn');
        if (verifyBtn && document.contains(verifyBtn)) {
          const isVisible = verifyBtn.offsetParent !== null || 
                           window.getComputedStyle(verifyBtn).display !== 'none';
          if (isVisible) {
            log('✅ 按鈕驗證成功：已插入且可見');
          } else {
            log('⚠️ 按鈕已插入但不可見');
          }
        } else {
          log('❌ 按鈕驗證失敗：未找到按鈕');
        }
      }, 100);
    }
    
    log('✅ 按鈕已建立並插入！', {
      inserted: inserted,
      button: button,
      parent: button.parentElement,
      position: button.getBoundingClientRect()
    });
    
    // 強制顯示按鈕（確保可見）
    button.style.display = 'inline-flex';
    button.style.visibility = 'visible';
    button.style.opacity = '1';
    
    // 如果使用固定位置，設定標記以便 MutationObserver 監聽頂部工具欄出現
    if (isFixedPosition) {
      button.setAttribute('data-fixed-position', 'true');
    }
  }

  // 處理查詢按鈕點擊
  async function handleQueryClick(event) {
    event.preventDefault();
    event.stopPropagation();

    const button = event.target.closest('#jira-crm-query-btn');
    if (!button) return;

    try {
      // 取得 Issue 資訊
      const issueKey = getIssueKey();
      if (!issueKey) {
        throw new Error('無法取得 Issue Key，請確認您在 Issue 頁面');
      }

      const title = getIssueTitle();
      
      // 取得設定（支援新版 jiraServerUrl 和舊版 jiraDomain）
      const settings = await chrome.storage.sync.get(['jiraApiToken', 'jiraEmail', 'jiraServerUrl', 'jiraDomain', 'companyFieldId']);
      
      // 優先使用 jiraServerUrl，向後兼容 jiraDomain
      const jiraServer = settings.jiraServerUrl || (settings.jiraDomain ? `https://${settings.jiraDomain}` : null);
      
      if (!settings.jiraApiToken || !jiraServer) {
        throw new Error('請先在擴充設定中設定 Jira API Token 和 Server URL');
      }

      // 收集查詢資訊（用於顯示在確認對話框）
      let taxId = null;
      let company = null;
      
      const customField12722 = await getCustomField12722();
      log('customfield_12722 欄位值:', customField12722);
      
      if (customField12722) {
        // 解析欄位值格式："統編 公司名稱" 或 "00000000 標準產品"
        const fieldMatch = customField12722.match(/^(\d{8})\s+(.+)$/);
        if (fieldMatch) {
          const fieldTaxId = fieldMatch[1];
          const fieldCompanyName = fieldMatch[2].trim();
          
          // 檢查是否為「標準產品」
          if (fieldTaxId === '00000000' || fieldCompanyName === '標準產品') {
            log('customfield_12722 為「標準產品」，從標題匹配公司名稱...');
            // 從標題匹配公司名稱
            const matchedCompany = await matchCompanyFromTitle(title);
            if (matchedCompany) {
              taxId = matchedCompany.taxId;
              company = matchedCompany.companyName;
              log('從標題匹配到公司:', company, '統編:', taxId);
            }
          } else {
            // 使用 customfield_12722 中的統編和公司名稱
            taxId = fieldTaxId;
            company = fieldCompanyName;
            log('使用 customfield_12722 的值，公司:', company, '統編:', taxId);
          }
        } else {
          // 如果格式不符合，嘗試直接使用（可能是公司名稱）
          company = customField12722;
          log('customfield_12722 格式不符合預期，嘗試從標題匹配...');
          const matchedCompany = await matchCompanyFromTitle(title);
          if (matchedCompany) {
            taxId = matchedCompany.taxId;
            company = matchedCompany.companyName;
          }
        }
      }
      
      // 如果 customfield_12722 未填寫或找不到，從標題匹配
      if (!taxId) {
        log('customfield_12722 未填寫或找不到，從標題匹配公司名稱...');
        const matchedCompany = await matchCompanyFromTitle(title);
        if (matchedCompany) {
          taxId = matchedCompany.taxId;
          company = matchedCompany.companyName;
          log('從標題匹配到公司:', company, '統編:', taxId);
        } else {
          // 如果還是找不到，嘗試使用原本的公司欄位邏輯（向後相容）
          log('從標題匹配失敗，嘗試使用原本的公司欄位邏輯...');
          const companyField = await getCompanyField(settings.companyFieldId);
          if (companyField) {
            company = companyField;
            const taxIdMatch = company.match(/\[(\d{8})\]/) || company.match(/-(\d{8})/);
            if (taxIdMatch) {
              taxId = taxIdMatch[1];
            }
          }
        }
      }

      // 取得已儲存的統編列表
      let savedTaxIds = [];
      try {
        const data = await chrome.storage.local.get('customerFieldData');
        if (data.customerFieldData && data.customerFieldData.options) {
          savedTaxIds = data.customerFieldData.options.map(option => {
            const optionValue = option.value || '';
            const taxIdMatch = optionValue.match(/^(\d{8})\s+(.+)$/);
            if (taxIdMatch) {
              return {
                taxId: taxIdMatch[1],
                companyName: taxIdMatch[2].trim(),
                fullValue: optionValue
              };
            } else {
              return {
                taxId: option.taxId || '',
                companyName: optionValue,
                fullValue: optionValue
              };
            }
          }).filter(item => item.taxId && item.taxId !== '00000000');
        }
      } catch (err) {
        log('取得已儲存的統編列表失敗:', err);
      }

      // 顯示確認對話框
      const confirmInfo = {
        customField12722: customField12722 || null,
        taxId: taxId || null,
        company: company || null,
        savedTaxIds: savedTaxIds,
        issueKey: issueKey,
        title: title,
        settings: settings
      };

      createConfirmDialog(confirmInfo);

    } catch (err) {
      error('收集查詢資訊時發生錯誤:', err);
      // 即使發生錯誤，也顯示對話框讓使用者可以搜尋
      const confirmInfo = {
        customField12722: null,
        taxId: null,
        company: null,
        savedTaxIds: [],
        issueKey: getIssueKey(),
        title: getIssueTitle(),
        settings: await chrome.storage.sync.get(['jiraApiToken', 'jiraEmail', 'jiraServerUrl', 'jiraDomain', 'companyFieldId']),
        error: err.message
      };
      createConfirmDialog(confirmInfo);
    }
  }

  // 建立確認對話框
  async function createConfirmDialog(info) {
    // #region agent log
    const isDashboardMode = window.location.pathname.includes('/boards/') || window.location.pathname.includes('/jira/software/');
    await debugLog('content-script.js:1114', 'createConfirmDialog called', {isDashboardMode, url: window.location.href, pathname: window.location.pathname}, 'A');
    // #endregion
    
    const overlay = document.createElement('div');
    overlay.className = 'jira-crm-confirm-dialog-overlay';
    
    const dialog = document.createElement('div');
    dialog.className = 'jira-crm-confirm-dialog';
    
    // 標題列
    const header = document.createElement('div');
    header.className = 'jira-crm-confirm-dialog-header';
    header.innerHTML = `
      <h3 class="jira-crm-confirm-dialog-title">確認查詢資訊</h3>
      <button class="jira-crm-confirm-dialog-close" aria-label="關閉">×</button>
    `;
    
    // 內容區域（左右分欄）
    const body = document.createElement('div');
    body.className = 'jira-crm-confirm-dialog-body';
    
    // 左側區域：查詢設定
    const leftPanel = document.createElement('div');
    leftPanel.className = 'jira-crm-confirm-dialog-left';
    
    // 客戶名稱欄位
    const companyFieldSection = document.createElement('div');
    companyFieldSection.className = 'jira-crm-confirm-dialog-section';
    companyFieldSection.innerHTML = `
      <label class="jira-crm-confirm-dialog-label">客戶名稱欄位 (customfield_12722)</label>
      <div class="jira-crm-confirm-dialog-value ${info.customField12722 ? '' : 'empty'}">
        ${info.customField12722 || '未找到或未填寫'}
      </div>
    `;
    
    // 統編資訊
    const taxIdSection = document.createElement('div');
    taxIdSection.className = 'jira-crm-confirm-dialog-section';
    taxIdSection.innerHTML = `
      <label class="jira-crm-confirm-dialog-label">查詢統編</label>
      <div class="jira-crm-confirm-dialog-value ${info.taxId ? '' : 'empty'}">
        ${info.taxId || '未找到'}
      </div>
    `;
    
    // 公司名稱
    const companySection = document.createElement('div');
    companySection.className = 'jira-crm-confirm-dialog-section';
    companySection.innerHTML = `
      <label class="jira-crm-confirm-dialog-label">公司名稱</label>
      <div class="jira-crm-confirm-dialog-value ${info.company ? '' : 'empty'}">
        ${info.company || '未找到'}
      </div>
    `;
    
    // 右側區域：查詢結果
    const rightPanel = document.createElement('div');
    rightPanel.className = 'jira-crm-confirm-dialog-right';
    
    const resultArea = document.createElement('div');
    resultArea.className = 'jira-crm-confirm-dialog-result-area';
    resultArea.innerHTML = `
      <div class="jira-crm-confirm-dialog-result-empty">
        查詢結果將顯示在這裡
      </div>
    `;
    
    rightPanel.appendChild(resultArea);
    
    // 將左右面板加入 body
    body.appendChild(leftPanel);
    body.appendChild(rightPanel);
    
    // 搜尋公司功能
    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.className = 'jira-crm-confirm-dialog-search';
    searchInput.placeholder = '輸入公司名稱或統編進行搜尋...';
    searchInput.tabIndex = 0; // 確保可以被 focus
    searchInput.setAttribute('autocomplete', 'off'); // 關閉自動完成，避免干擾
    searchInput.disabled = false; // 明確設定為不禁用，確保搜尋框永遠可用
    
    // Dashboard 模式下加強樣式保護
    // 使用最大 z-index 值，確保在 Dashboard 模式下也能使用
    searchInput.style.zIndex = '2147483647';
    searchInput.style.pointerEvents = 'auto';
    searchInput.style.cursor = 'text';
    searchInput.style.position = 'static'; // 使用 static 避免建立新的堆疊上下文
    
    // 確保輸入框可以正常接收點擊和輸入事件
    searchInput.addEventListener('mousedown', (e) => {
      // #region agent log
      debugLog('content-script.js:1201', 'Search input mousedown event', {
        isDashboardMode,
        eventType: e.type,
        eventTarget: e.target.tagName,
        eventCurrentTarget: e.currentTarget.tagName,
        eventPhase: e.eventPhase
      }, 'C');
      // #endregion
      e.stopPropagation(); // 阻止事件冒泡，避免被 overlay 攔截
      e.preventDefault(); // 防止預設行為干擾
      // 確保輸入框不會被禁用
      if (searchInput.disabled) {
        searchInput.disabled = false;
      }
      // 確保樣式正確
      searchInput.style.pointerEvents = 'auto';
      searchInput.style.zIndex = '2147483647';
      searchInput.style.position = 'static'; // 使用 static 避免建立新的堆疊上下文
      searchInput.focus(); // 立即 focus
    }, true); // 使用 capture phase 確保優先處理
    
    searchInput.addEventListener('click', (e) => {
      // #region agent log
      debugLog('content-script.js:1214', 'Search input click event', {
        isDashboardMode,
        eventType: e.type,
        eventTarget: e.target.tagName,
        eventCurrentTarget: e.currentTarget.tagName,
        eventPhase: e.eventPhase
      }, 'C');
      // #endregion
      e.stopPropagation(); // 阻止事件冒泡
      e.preventDefault(); // 防止預設行為干擾
      // 確保輸入框不會被禁用
      if (searchInput.disabled) {
        searchInput.disabled = false;
      }
      // 確保樣式正確
      searchInput.style.pointerEvents = 'auto';
      searchInput.style.zIndex = '2147483647';
      searchInput.style.position = 'static'; // 使用 static 避免建立新的堆疊上下文
      searchInput.focus(); // 確保 focus
    }, true); // 使用 capture phase 確保優先處理
    
    // 監聽輸入事件，確保輸入框不會被意外禁用
    searchInput.addEventListener('input', (e) => {
      // #region agent log
      debugLog('content-script.js:1231', 'Search input input event', {
        isDashboardMode,
        eventType: e.type,
        value: e.target.value,
        disabled: searchInput.disabled
      }, 'C');
      // #endregion
      // 確保輸入框不會被禁用
      if (searchInput.disabled) {
        searchInput.disabled = false;
      }
      // 確保樣式正確
      searchInput.style.pointerEvents = 'auto';
      searchInput.style.zIndex = '2147483647';
      searchInput.style.position = 'static'; // 使用 static 避免建立新的堆疊上下文
    });
    
    // 監聽 focus 事件，確保輸入框可以正常 focus
    searchInput.addEventListener('focus', (e) => {
      // #region agent log
      debugLog('content-script.js:1238', 'Search input focus event', {
        isDashboardMode,
        eventType: e.type,
        activeElement: document.activeElement?.tagName,
        activeElementId: document.activeElement?.id
      }, 'C');
      // #endregion
      e.stopPropagation();
      // 確保樣式正確
      searchInput.style.pointerEvents = 'auto';
      searchInput.style.zIndex = '2147483647';
      searchInput.style.position = 'static'; // 使用 static 避免建立新的堆疊上下文
    }, true);
    
    const searchResultsContainer = document.createElement('div');
    searchResultsContainer.className = 'jira-crm-confirm-dialog-search-results';
    
    const finalSelectionContainer = document.createElement('div');
    finalSelectionContainer.className = 'jira-crm-confirm-dialog-final-selection';
    
    // 儲存最終選擇的公司資料
    let selectedCompany = null;
    let queryBtnRef = null; // 查詢按鈕引用
    let queryAndCommentBtnRef = null; // 查詢並附加至評論按鈕引用
    
    // 更新最終選擇顯示和按鈕狀態
    function updateFinalSelection() {
      const finalTaxId = selectedCompany ? selectedCompany.taxId : info.taxId;
      const finalCompany = selectedCompany ? selectedCompany.companyName : info.company;
      
      // 確保搜尋輸入框永遠不會被禁用
      if (searchInput && searchInput.disabled) {
        searchInput.disabled = false;
      }
      
      // 確保按鈕引用存在（防止 Dashboard 模式下的時序問題）
      if (!queryBtnRef || !queryAndCommentBtnRef) {
        // 嘗試重新取得按鈕引用
        const footer = dialog.querySelector('.jira-crm-confirm-dialog-footer');
        if (footer) {
          const btn1 = footer.querySelector('.jira-crm-confirm-dialog-btn-query');
          const btn2 = footer.querySelector('.jira-crm-confirm-dialog-btn-query-and-comment');
          if (btn1) queryBtnRef = btn1;
          if (btn2) queryAndCommentBtnRef = btn2;
        }
      }
      
      // 更新最終選擇顯示
      if (finalTaxId) {
        finalSelectionContainer.innerHTML = `
          <label class="jira-crm-confirm-dialog-label">最終選擇</label>
          <div class="jira-crm-confirm-dialog-value">
            <strong>統編：</strong>${finalTaxId}<br>
            <strong>公司名稱：</strong>${finalCompany || '未知'}
          </div>
        `;
        // 啟用兩個查詢按鈕（確保按鈕存在且可操作）
        if (queryBtnRef && queryBtnRef.parentElement) {
          queryBtnRef.disabled = false;
          queryBtnRef.removeAttribute('disabled'); // 同時移除 disabled 屬性
        }
        if (queryAndCommentBtnRef && queryAndCommentBtnRef.parentElement) {
          queryAndCommentBtnRef.disabled = false;
          queryAndCommentBtnRef.removeAttribute('disabled'); // 同時移除 disabled 屬性
        }
      } else {
        finalSelectionContainer.innerHTML = `
          <label class="jira-crm-confirm-dialog-label">最終選擇</label>
          <div class="jira-crm-confirm-dialog-value empty">請選擇或輸入統編</div>
        `;
        // 停用兩個查詢按鈕（但搜尋框保持可用）
        if (queryBtnRef && queryBtnRef.parentElement) {
          queryBtnRef.disabled = true;
        }
        if (queryAndCommentBtnRef && queryAndCommentBtnRef.parentElement) {
          queryAndCommentBtnRef.disabled = true;
        }
      }
    }
    
    // 搜尋函數
    function searchCompanies(keyword) {
      if (!keyword || !info.savedTaxIds || info.savedTaxIds.length === 0) {
        searchResultsContainer.innerHTML = '';
        return;
      }
      
      const keywordLower = keyword.toLowerCase().trim();
      const matches = info.savedTaxIds
        .filter(item => {
          const companyName = (item.companyName || '').toLowerCase();
          const taxId = (item.taxId || '').toString();
          return companyName.includes(keywordLower) || taxId.includes(keywordLower);
        })
        .slice(0, 3); // 最多顯示3筆
      
      if (matches.length === 0) {
        searchResultsContainer.innerHTML = '<div class="jira-crm-confirm-dialog-search-no-results">未找到匹配的公司</div>';
        return;
      }
      
      searchResultsContainer.innerHTML = '';
      const resultsList = document.createElement('div');
      resultsList.className = 'jira-crm-confirm-dialog-search-results-list';
      
      matches.forEach(item => {
        const resultItem = document.createElement('div');
        resultItem.className = 'jira-crm-confirm-dialog-search-result-item';
        resultItem.innerHTML = `
          <span class="jira-crm-confirm-dialog-search-result-text">${item.taxId} - ${item.companyName}</span>
          <button class="jira-crm-confirm-dialog-search-result-btn">選擇</button>
        `;
        
        const selectBtn = resultItem.querySelector('.jira-crm-confirm-dialog-search-result-btn');
        selectBtn.addEventListener('click', () => {
          selectedCompany = item;
          // 確保按鈕引用存在後再更新
          if (!queryBtnRef || !queryAndCommentBtnRef) {
            const footer = dialog.querySelector('.jira-crm-confirm-dialog-footer');
            if (footer) {
              queryBtnRef = footer.querySelector('.jira-crm-confirm-dialog-btn-query');
              queryAndCommentBtnRef = footer.querySelector('.jira-crm-confirm-dialog-btn-query-and-comment');
            }
          }
          updateFinalSelection();
          searchInput.value = '';
          searchResultsContainer.innerHTML = '';
        });
        
        resultsList.appendChild(resultItem);
      });
      
      searchResultsContainer.appendChild(resultsList);
    }
    
    // 防抖搜尋
    let searchTimeout = null;
    const originalInputHandler = (e) => {
      // 確保輸入框不會被禁用
      if (searchInput.disabled) {
        searchInput.disabled = false;
      }
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        searchCompanies(e.target.value);
      }, 300);
    };
    searchInput.addEventListener('input', originalInputHandler);
    
    // 最終選擇區域（放在最上方）
    const finalSelectionSection = document.createElement('div');
    finalSelectionSection.className = 'jira-crm-confirm-dialog-section';
    finalSelectionSection.appendChild(finalSelectionContainer);
    
    // 搜尋區域（放在最終選擇下方）
    const searchSection = document.createElement('div');
    searchSection.className = 'jira-crm-confirm-dialog-section';
    searchSection.innerHTML = '<label class="jira-crm-confirm-dialog-label">搜尋公司</label>';
    searchSection.appendChild(searchInput);
    searchSection.appendChild(searchResultsContainer);
    
    // 按照順序插入：最終選擇 -> 確認查詢資訊 -> 搜尋區域
    leftPanel.appendChild(finalSelectionSection);
    leftPanel.appendChild(companyFieldSection);
    leftPanel.appendChild(taxIdSection);
    leftPanel.appendChild(companySection);
    leftPanel.appendChild(searchSection);
    
    // 按鈕區域
    const footer = document.createElement('div');
    footer.className = 'jira-crm-confirm-dialog-footer';
    footer.innerHTML = `
      <button class="jira-crm-confirm-dialog-btn jira-crm-confirm-dialog-btn-cancel">取消</button>
      <button class="jira-crm-confirm-dialog-btn jira-crm-confirm-dialog-btn-query" ${!info.taxId ? 'disabled' : ''}>查詢</button>
      <button class="jira-crm-confirm-dialog-btn jira-crm-confirm-dialog-btn-query-and-comment" ${!info.taxId ? 'disabled' : ''}>查詢並附加至評論</button>
    `;
    
    dialog.appendChild(header);
    dialog.appendChild(body);
    dialog.appendChild(footer);
    overlay.appendChild(dialog);
    
    // 關閉按鈕事件
    const closeBtn = header.querySelector('.jira-crm-confirm-dialog-close');
    const cancelBtn = footer.querySelector('.jira-crm-confirm-dialog-btn-cancel');
    const queryBtn = footer.querySelector('.jira-crm-confirm-dialog-btn-query');
    const queryAndCommentBtn = footer.querySelector('.jira-crm-confirm-dialog-btn-query-and-comment');
    
    // 確保按鈕元素存在（防止 Dashboard 模式下的時序問題）
    if (!queryBtn || !queryAndCommentBtn) {
      error('無法找到查詢按鈕元素，請重新開啟對話框');
      overlay.remove();
      return overlay;
    }
    
    // 設定按鈕引用，以便 updateFinalSelection 可以使用
    queryBtnRef = queryBtn; // 用於啟用/停用查詢按鈕
    queryAndCommentBtnRef = queryAndCommentBtn; // 用於啟用/停用查詢並附加至評論按鈕
    
    // 確保按鈕引用已正確設定後再更新狀態
    const ensureButtonRefs = () => {
      if (!queryBtnRef) {
        queryBtnRef = queryBtn;
      }
      if (!queryAndCommentBtnRef) {
        queryAndCommentBtnRef = queryAndCommentBtn;
      }
    };
    
    const closeDialog = () => {
      overlay.remove();
    };
    
    closeBtn.addEventListener('click', closeDialog);
    cancelBtn.addEventListener('click', closeDialog);
    overlay.addEventListener('click', (e) => {
      // 只關閉對話框當點擊的是 overlay 本身，而不是對話框內的任何元素
      // 特別要排除輸入框和其他可互動元素
      if (e.target === overlay) {
        closeDialog();
      }
    });
    
    // 確保對話框內的點擊事件不會關閉對話框
    dialog.addEventListener('click', (e) => {
      e.stopPropagation(); // 阻止事件冒泡到 overlay
    });
    
    // 確保按鈕引用已設定
    ensureButtonRefs();
    
    // 初始化最終選擇顯示（需要在按鈕建立之後）
    updateFinalSelection();
    
    // 在 Dashboard 模式下，可能需要額外的延遲來確保 DOM 完全渲染
    // 再次檢查並更新按鈕狀態（防止時序問題）
    setTimeout(() => {
      ensureButtonRefs();
      updateFinalSelection();
    }, 100);
    
    // 儲存查詢結果（用於附加至評論）
    let queryResult = null;
    
    // 查詢按鈕事件（在對話框中執行查詢並顯示結果）
    queryBtn.addEventListener('click', async () => {
      // 確保按鈕引用正確（防止 Dashboard 模式下的問題）
      if (!queryBtnRef) {
        queryBtnRef = queryBtn;
      }
      if (!queryAndCommentBtnRef) {
        queryAndCommentBtnRef = queryAndCommentBtn;
      }
      
      // 取得最終選擇的公司資料（可能從搜尋結果中選擇）
      const finalTaxId = selectedCompany ? selectedCompany.taxId : info.taxId;
      const finalCompany = selectedCompany ? selectedCompany.companyName : info.company;
      
      if (!finalTaxId) {
        // 在對話框中顯示錯誤訊息
        const errorMsg = document.createElement('div');
        errorMsg.className = 'jira-crm-confirm-dialog-error';
        errorMsg.textContent = '無法查詢：請選擇或輸入統編';
        errorMsg.style.color = '#DE350B';
        errorMsg.style.marginTop = '12px';
        errorMsg.style.padding = '8px';
        errorMsg.style.backgroundColor = '#FFEBE6';
        errorMsg.style.borderRadius = '4px';
        
        // 移除舊的錯誤訊息
        const oldError = leftPanel.querySelector('.jira-crm-confirm-dialog-error');
        if (oldError) {
          oldError.remove();
        }
        
        leftPanel.appendChild(errorMsg);
        return;
      }
      
      // 更新 info 為最終選擇的值
      info.taxId = finalTaxId;
      info.company = finalCompany;
      
      // 執行查詢並在右側顯示結果
      await executeQueryInDialog(info, resultArea, rightPanel);
    });
    
    // 查詢並附加至評論按鈕事件
    queryAndCommentBtn.addEventListener('click', async () => {
      // 確保按鈕引用正確（防止 Dashboard 模式下的問題）
      if (!queryBtnRef) {
        queryBtnRef = queryBtn;
      }
      if (!queryAndCommentBtnRef) {
        queryAndCommentBtnRef = queryAndCommentBtn;
      }
      
      // 取得最終選擇的公司資料
      const finalTaxId = selectedCompany ? selectedCompany.taxId : info.taxId;
      const finalCompany = selectedCompany ? selectedCompany.companyName : info.company;
      
      if (!finalTaxId) {
        // 在對話框中顯示錯誤訊息
        const errorMsg = document.createElement('div');
        errorMsg.className = 'jira-crm-confirm-dialog-error';
        errorMsg.textContent = '無法查詢：請選擇或輸入統編';
        errorMsg.style.color = '#DE350B';
        errorMsg.style.marginTop = '12px';
        errorMsg.style.padding = '8px';
        errorMsg.style.backgroundColor = '#FFEBE6';
        errorMsg.style.borderRadius = '4px';
        
        // 移除舊的錯誤訊息
        const oldError = leftPanel.querySelector('.jira-crm-confirm-dialog-error');
        if (oldError) {
          oldError.remove();
        }
        
        leftPanel.appendChild(errorMsg);
        return;
      }
      
      // 更新 info 為最終選擇的值
      info.taxId = finalTaxId;
      info.company = finalCompany;
      
      closeDialog();
      // 執行查詢並立即附加至評論
      executeQuery(info);
    });
    
    // ESC 鍵關閉
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        closeDialog();
        document.removeEventListener('keydown', handleEsc);
      }
    };
    document.addEventListener('keydown', handleEsc);
    
    document.body.appendChild(overlay);
    
    // #region agent log
    const overlayRect = overlay.getBoundingClientRect();
    const overlayComputedStyle = window.getComputedStyle(overlay);
    const dialogRect = dialog.getBoundingClientRect();
    const dialogComputedStyle = window.getComputedStyle(dialog);
    await debugLog('content-script.js:1572', 'Dialog appended to DOM', {
      isDashboardMode,
      overlayZIndex: overlayComputedStyle.zIndex,
      overlayPointerEvents: overlayComputedStyle.pointerEvents,
      overlayPosition: overlayComputedStyle.position,
      dialogZIndex: dialogComputedStyle.zIndex,
      dialogPointerEvents: dialogComputedStyle.pointerEvents,
      overlayParent: overlay.parentElement?.tagName,
      overlayParentId: overlay.parentElement?.id,
      overlayParentClass: overlay.parentElement?.className
    }, 'A');
    // #endregion
    
    // 對話框開啟後，自動 focus 到搜尋輸入框（使用 setTimeout 確保 DOM 已完全渲染）
    setTimeout(async () => {
      try {
        // 確保搜尋輸入框永遠不會被禁用
        if (searchInput.disabled) {
          searchInput.disabled = false;
        }
        
        // Dashboard 模式下加強樣式保護
        // 使用最大 z-index 值，確保在 Dashboard 模式下也能使用
        searchInput.style.zIndex = '2147483647';
        searchInput.style.pointerEvents = 'auto';
        searchInput.style.cursor = 'text';
        searchInput.style.position = 'static'; // 使用 static 避免建立新的堆疊上下文
        // 移除 isolation，因為 position: static 時不需要
        searchInput.removeAttribute('readonly');
        searchInput.removeAttribute('disabled');
        
        // #region agent log
        const searchInputRect = searchInput.getBoundingClientRect();
        const searchInputComputedStyle = window.getComputedStyle(searchInput);
        const elementsAtPoint = document.elementsFromPoint(searchInputRect.left + searchInputRect.width / 2, searchInputRect.top + searchInputRect.height / 2);
        await debugLog('content-script.js:1587', 'Search input styles applied', {
          isDashboardMode,
          searchInputZIndex: searchInputComputedStyle.zIndex,
          searchInputPointerEvents: searchInputComputedStyle.pointerEvents,
          searchInputDisabled: searchInput.disabled,
          searchInputReadOnly: searchInput.readOnly,
          searchInputRect: {left: searchInputRect.left, top: searchInputRect.top, width: searchInputRect.width, height: searchInputRect.height},
          elementsAtPoint: elementsAtPoint.slice(0, 5).map(el => ({
            tag: el.tagName,
            id: el.id,
            class: el.className,
            zIndex: window.getComputedStyle(el).zIndex
          }))
        }, 'B');
        // #endregion
        
        // 確保按鈕引用已正確設定（防止 Dashboard 模式下的時序問題）
        if (!queryBtnRef || !queryAndCommentBtnRef) {
          const footer = dialog.querySelector('.jira-crm-confirm-dialog-footer');
          if (footer) {
            queryBtnRef = footer.querySelector('.jira-crm-confirm-dialog-btn-query');
            queryAndCommentBtnRef = footer.querySelector('.jira-crm-confirm-dialog-btn-query-and-comment');
            // 重新更新按鈕狀態
            updateFinalSelection();
          }
        }
        
        // 確保對話框和 overlay 的樣式正確（Dashboard 模式）
        // 使用最大 z-index 值，確保在 Dashboard 模式下也能顯示在最上層
        overlay.style.zIndex = '2147483646';
        overlay.style.pointerEvents = 'auto';
        dialog.style.zIndex = '2147483647';
        dialog.style.pointerEvents = 'auto';
        
        // #region agent log
        const overlayFinalStyle = window.getComputedStyle(overlay);
        const dialogFinalStyle = window.getComputedStyle(dialog);
        const searchInputFinalStyle = window.getComputedStyle(searchInput);
        const parentChain = [];
        let current = overlay.parentElement;
        while (current && parentChain.length < 5) {
          const parentStyle = window.getComputedStyle(current);
          parentChain.push({
            tag: current.tagName,
            id: current.id,
            class: current.className,
            zIndex: parentStyle.zIndex,
            pointerEvents: parentStyle.pointerEvents,
            position: parentStyle.position
          });
          current = current.parentElement;
        }
        await debugLog('content-script.js:1602', 'Final styles after setTimeout', {
          isDashboardMode,
          overlayZIndex: overlayFinalStyle.zIndex,
          overlayPointerEvents: overlayFinalStyle.pointerEvents,
          dialogZIndex: dialogFinalStyle.zIndex,
          dialogPointerEvents: dialogFinalStyle.pointerEvents,
          searchInputZIndex: searchInputFinalStyle.zIndex,
          searchInputPointerEvents: searchInputFinalStyle.pointerEvents,
          parentChain
        }, 'A');
        // #endregion
        
        searchInput.focus();
        // #region agent log
        const focusResult = document.activeElement === searchInput;
        await debugLog('content-script.js:1607', 'First focus attempt result', {
          isDashboardMode,
          focusSuccess: focusResult,
          activeElement: document.activeElement?.tagName,
          activeElementId: document.activeElement?.id,
          searchInputId: searchInput.id
        }, 'D');
        // #endregion
        // 如果 focus 失敗，嘗試再次 focus（可能是因為動畫或其他原因）
        if (document.activeElement !== searchInput) {
          setTimeout(async () => {
            // #region agent log
            const elementsAtPoint2 = document.elementsFromPoint(searchInputRect.left + searchInputRect.width / 2, searchInputRect.top + searchInputRect.height / 2);
            const topElement = elementsAtPoint2[0];
            const topElementStyle = window.getComputedStyle(topElement);
            await debugLog('content-script.js:1610', 'Focus failed, checking blocking elements', {
              isDashboardMode,
              topElementTag: topElement.tagName,
              topElementId: topElement.id,
              topElementClass: topElement.className,
              topElementZIndex: topElementStyle.zIndex,
              topElementPointerEvents: topElementStyle.pointerEvents,
              topElementPosition: topElementStyle.position,
              isSearchInput: topElement === searchInput,
              elementsAtPoint: elementsAtPoint2.slice(0, 3).map(el => ({
                tag: el.tagName,
                id: el.id,
                class: el.className,
                zIndex: window.getComputedStyle(el).zIndex
              }))
            }, 'B');
            // #endregion
            // 再次確保搜尋輸入框不會被禁用
            if (searchInput.disabled) {
              searchInput.disabled = false;
            }
            // 再次確保樣式正確
            searchInput.style.zIndex = '2147483647';
            searchInput.style.pointerEvents = 'auto';
            searchInput.style.cursor = 'text';
            searchInput.style.position = 'static'; // 使用 static 避免建立新的堆疊上下文
            searchInput.removeAttribute('readonly');
            searchInput.removeAttribute('disabled');
            
            // 再次確保按鈕狀態正確
            if (!queryBtnRef || !queryAndCommentBtnRef) {
              const footer = dialog.querySelector('.jira-crm-confirm-dialog-footer');
              if (footer) {
                queryBtnRef = footer.querySelector('.jira-crm-confirm-dialog-btn-query');
                queryAndCommentBtnRef = footer.querySelector('.jira-crm-confirm-dialog-btn-query-and-comment');
                updateFinalSelection();
              }
            }
            searchInput.focus();
            // #region agent log
            setTimeout(async () => {
              await debugLog('content-script.js:1631', 'Second focus attempt result', {
                isDashboardMode,
                focusSuccess: document.activeElement === searchInput,
                activeElement: document.activeElement?.tagName,
                activeElementId: document.activeElement?.id
              }, 'D');
            }, 50);
            // #endregion
          }, 100);
        }
      } catch (err) {
        log('自動 focus 搜尋輸入框失敗:', err);
      }
    }, 100);
    
    return overlay;
  }

  // 將 Markdown 轉換為 HTML 預覽
  function markdownToHTML(markdown) {
    let html = markdown;
    
    // 轉義 HTML 特殊字元（先處理，避免後續處理時被誤解析）
    html = html.replace(/&/g, '&amp;');
    html = html.replace(/</g, '&lt;');
    html = html.replace(/>/g, '&gt;');
    
    // 標題
    html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');
    
    // 粗體和斜體（先處理粗體，避免與斜體衝突）
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
    
    // 表格處理
    const lines = html.split('\n');
    const processedLines = [];
    let inTable = false;
    let tableHTML = '';
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      
      // 檢查是否為水平線（必須是獨立的一行，且至少三個連字號）
      if (line.match(/^---+\s*$/)) {
        // 如果正在處理表格，先結束表格
        if (inTable) {
          tableHTML += '</tbody>\n</table>';
          processedLines.push(tableHTML);
          tableHTML = '';
          inTable = false;
        }
        // 添加水平線
        processedLines.push('<hr>');
        continue;
      }
      
      // 檢查是否為表格行
      if (line.includes('|') && line.length > 0) {
        // 檢查是否為分隔行（例如：|------|------| 或 |---|---|）
        // 匹配模式：以 | 開頭和結尾，中間只有連字號、冒號或空格
        if (line.match(/^\|[\s\-:]+\|\s*$/) || line.match(/^[\s]*\|[\s\-:]+\|[\s]*$/)) {
          // 分隔行，跳過
          continue;
        }
        
        // 檢查是否整行都是連字號（可能是誤解析的分隔行）
        const cells = line.split('|').map(cell => cell.trim()).filter(cell => cell.length > 0);
        const isAllDashes = cells.length > 0 && cells.every(cell => /^[\-]+$/.test(cell));
        if (isAllDashes) {
          // 整行都是連字號，跳過
          continue;
        }
        
        if (!inTable) {
          // 開始表格
          inTable = true;
          tableHTML = '<table class="jira-crm-markdown-table">\n<thead>\n<tr>';
          
          // 解析標題行
          const headerCells = line.split('|')
            .map(cell => cell.trim())
            .filter(cell => cell.length > 0);
          
          // 計算每個欄位的寬度百分比（平均分配）
          const columnCount = headerCells.length;
          const columnWidth = columnCount > 0 ? `${100 / columnCount}%` : 'auto';
          
          headerCells.forEach(cell => {
            tableHTML += `<th style="width: ${columnWidth};">${cell}</th>`;
          });
          
          tableHTML += '</tr>\n</thead>\n<tbody>\n';
        } else {
          // 表格資料行
          const cells = line.split('|')
            .map(cell => cell.trim())
            .filter(cell => cell.length > 0);
          
          if (cells.length > 0) {
            // 檢查是否整行都是連字號（可能是誤解析的分隔行）
            const isAllDashes = cells.every(cell => /^[\-]+$/.test(cell));
            if (!isAllDashes) {
              tableHTML += '<tr>';
              cells.forEach(cell => {
                // 如果單個儲存格只有連字號，顯示為空或顯示為 "-"
                const displayCell = cell === '-' || /^[\-]+$/.test(cell) ? '-' : cell;
                tableHTML += `<td>${displayCell}</td>`;
              });
              tableHTML += '</tr>\n';
            }
          }
        }
      } else {
        // 非表格行
        if (inTable) {
          // 結束表格
          tableHTML += '</tbody>\n</table>';
          processedLines.push(tableHTML);
          tableHTML = '';
          inTable = false;
        }
        
        if (line.length > 0) {
          processedLines.push(line);
        }
      }
    }
    
    // 處理最後的表格
    if (inTable) {
      tableHTML += '</tbody>\n</table>';
      processedLines.push(tableHTML);
    }
    
    html = processedLines.join('\n');
    
    // 段落處理（將連續的文字行包裝成段落）
    html = html.split('\n\n').map(block => {
      block = block.trim();
      if (!block) return '';
      
      // 如果已經是 HTML 標籤（包括 hr），不處理
      if (block.match(/^<[h|t|d|u|e|r]/)) {
        return block;
      }
      
      // 否則包裝成段落
      return `<p>${block.replace(/\n/g, '<br>')}</p>`;
    }).join('\n');
    
    return html;
  }

  // 在對話框中執行查詢並顯示結果
  async function executeQueryInDialog(info, resultArea, rightPanel) {
    // 顯示載入狀態
    resultArea.innerHTML = `
      <div class="jira-crm-confirm-dialog-result-loading">
        <div class="jira-crm-confirm-dialog-result-loading-spinner"></div>
        <div>查詢中...</div>
      </div>
    `;
    
    // 停用查詢按鈕
    const queryBtn = document.querySelector('.jira-crm-confirm-dialog-btn-query');
    const queryAndCommentBtn = document.querySelector('.jira-crm-confirm-dialog-btn-query-and-comment');
    if (queryBtn) queryBtn.disabled = true;
    if (queryAndCommentBtn) queryAndCommentBtn.disabled = true;
    
    try {
      const issueKey = info.issueKey;
      const title = info.title;
      const settings = info.settings;
      const taxId = info.taxId;
      const company = info.company || '未知公司';

      if (!issueKey) {
        throw new Error('無法取得 Issue Key，請確認您在 Issue 頁面');
      }

      // 優先使用 jiraServerUrl，向後兼容 jiraDomain
      const jiraServer = settings.jiraServerUrl || (settings.jiraDomain ? `https://${settings.jiraDomain}` : null);
      
      if (!settings.jiraApiToken || !jiraServer) {
        throw new Error('請先在擴充設定中設定 Jira API Token 和 Server URL');
      }

      if (!taxId) {
        throw new Error('無法取得統編');
      }

      log('開始查詢 CRM 資料，統編:', taxId, '公司名稱:', company);

      // 透過 Background Script 呼叫 CRM API
      const formatter = new CommentFormatter();

      // 並行查詢三個 API
      log('開始並行查詢三個 CRM API...');
      const [contactsResult, customerInfoResult, customRecordsResult] = await Promise.all([
        chrome.runtime.sendMessage({
          action: 'callCRMAPI',
          data: {
            method: 'getContacts',
            companyName: company,
            taxId: taxId
          }
        }).catch(err => {
          log('聯絡人 API 查詢失敗:', err);
          return { success: false, error: err.message };
        }),
        chrome.runtime.sendMessage({
          action: 'callCRMAPI',
          data: {
            method: 'getCustomerInfo',
            companyName: company,
            taxId: taxId
          }
        }).catch(err => {
          log('版更客戶 API 查詢失敗:', err);
          return { success: false, error: err.message };
        }),
        chrome.runtime.sendMessage({
          action: 'callCRMAPI',
          data: {
            method: 'getCustomRecords',
            companyName: company,
            taxId: taxId
          }
        }).catch(err => {
          log('客製紀錄 API 查詢失敗:', err);
          return { success: false, error: err.message };
        })
      ]);

      // 處理查詢結果
      const contacts = contactsResult.success ? contactsResult.data : null;
      const customerInfo = customerInfoResult.success ? customerInfoResult.data : null;
      const customRecords = customRecordsResult.success ? customRecordsResult.data : null;

      log('查詢結果:', { contacts, customerInfo, customRecords });

      // 格式化查詢結果
      const markdown = formatter.formatCRMData({
        contacts: contacts,
        customerInfo: customerInfo,
        customRecords: customRecords
      });

      // 將 Markdown 轉換為 HTML 預覽
      const htmlPreview = markdownToHTML(markdown);

      // 顯示查詢結果（使用 HTML 預覽）
      resultArea.innerHTML = `
        <div class="jira-crm-confirm-dialog-result-content">
          ${htmlPreview}
        </div>
      `;

      // 檢查是否已經有附加按鈕，如果有的話先移除
      const existingAppendBtn = rightPanel.querySelector('.jira-crm-confirm-dialog-append-btn');
      if (existingAppendBtn) {
        existingAppendBtn.remove();
      }
      
      // 新增附加至評論按鈕
      const appendBtn = document.createElement('button');
      appendBtn.className = 'jira-crm-confirm-dialog-append-btn';
      appendBtn.textContent = '附加至評論';
      appendBtn.addEventListener('click', async () => {
        try {
          appendBtn.disabled = true;
          appendBtn.textContent = '附加中...';
          
          // 使用 Background Script 的 addComment action（與 executeQuery 相同的方式）
          const response = await chrome.runtime.sendMessage({
            action: 'addComment',
            data: {
              issueKey,
              markdown,
              jiraApiToken: settings.jiraApiToken,
              jiraEmail: settings.jiraEmail,
              jiraServerUrl: jiraServer
            }
          });

          if (response && response.success) {
            log('✅ 評論已成功附加');
            
            // 關閉對話框
            const overlay = document.querySelector('.jira-crm-confirm-dialog-overlay');
            if (overlay) {
              overlay.remove();
            }
            
            // 刷新頁面以顯示新添加的評論（強制重新載入，清除快取）
            setTimeout(() => {
              window.location.reload(true);
            }, 500); // 延遲 500ms 確保 API 請求完成
          } else {
            const errorMsg = (response && response.error) || '附加評論失敗，請稍後再試';
            throw new Error(errorMsg);
          }
        } catch (err) {
          error('附加評論時發生錯誤:', err);
          appendBtn.disabled = false;
          appendBtn.textContent = '附加至評論';
          alert('附加評論失敗：\n\n' + err.message);
        }
      });

      rightPanel.appendChild(appendBtn);

      // 重新啟用查詢按鈕
      if (queryBtn) queryBtn.disabled = false;
      if (queryAndCommentBtn) queryAndCommentBtn.disabled = false;

    } catch (err) {
      error('查詢 CRM 資料時發生錯誤:', err);
      
      // 顯示錯誤訊息
      resultArea.innerHTML = `
        <div class="jira-crm-confirm-dialog-result-error">
          <strong>查詢失敗</strong><br>
          ${err.message}
        </div>
      `;

      // 重新啟用查詢按鈕
      if (queryBtn) queryBtn.disabled = false;
      if (queryAndCommentBtn) queryAndCommentBtn.disabled = false;
    }
  }

  // 執行實際的查詢（原本的 handleQueryClick 邏輯）
  async function executeQuery(info) {
    const button = document.getElementById('jira-crm-query-btn');
    if (!button) return;

    // 儲存原始狀態
    const originalHTML = button.innerHTML;
    const originalDisabled = button.disabled;

    // 顯示載入狀態 - 確保動畫持續顯示
    button.disabled = true;
    const iconImg = button.querySelector('.btn-icon-img');
    if (iconImg) {
      // 確保動畫持續顯示
      iconImg.style.opacity = '0.6';
      iconImg.style.animation = 'spin 1s linear infinite';
      iconImg.style.transformOrigin = 'center center';
      iconImg.style.willChange = 'transform';
      // 防止動畫被清除
      iconImg.setAttribute('data-loading', 'true');
    } else {
      button.innerHTML = '<img src="' + getExtensionURL('icons/icon48.png') + '" alt="載入中" class="btn-icon-img" style="opacity: 0.6; animation: spin 1s linear infinite; transform-origin: center center; will-change: transform;" data-loading="true">';
    }

    // 確保按鈕在整個查詢過程中保持載入狀態
    const ensureLoadingState = () => {
      const currentIcon = button.querySelector('.btn-icon-img');
      if (currentIcon && !currentIcon.hasAttribute('data-loading')) {
        currentIcon.style.opacity = '0.6';
        currentIcon.style.animation = 'spin 1s linear infinite';
        currentIcon.style.transformOrigin = 'center center';
        currentIcon.style.willChange = 'transform';
        currentIcon.setAttribute('data-loading', 'true');
      }
      button.disabled = true;
    };

    try {
      // 使用傳入的資訊（從確認對話框）
      const issueKey = info.issueKey;
      const title = info.title;
      const settings = info.settings;
      const taxId = info.taxId;
      const company = info.company || '未知公司';

      if (!issueKey) {
        throw new Error('無法取得 Issue Key，請確認您在 Issue 頁面');
      }

      // 優先使用 jiraServerUrl，向後兼容 jiraDomain
      const jiraServer = settings.jiraServerUrl || (settings.jiraDomain ? `https://${settings.jiraDomain}` : null);
      
      if (!settings.jiraApiToken || !jiraServer) {
        throw new Error('請先在擴充設定中設定 Jira API Token 和 Server URL');
      }

      if (!taxId) {
        throw new Error('無法取得統編。請確認：\n1. customfield_12722 欄位有正確的值\n2. 標題中包含公司名稱\n3. 已更新公司統編資訊列表');
      }

      log('開始查詢 CRM 資料，統編:', taxId, '公司名稱:', company);

      // 透過 Background Script 呼叫 CRM API（使用混合方案處理 cookie）
      const formatter = new CommentFormatter();

      // 並行查詢三個 API（透過 background script）
      log('開始並行查詢三個 CRM API...');
      const [contactsResult, customerInfoResult, customRecordsResult] = await Promise.all([
        chrome.runtime.sendMessage({
          action: 'callCRMAPI',
          data: {
            method: 'getContacts',
            companyName: company,
            taxId: taxId
          }
        }).catch(err => {
          log('聯絡人 API 查詢失敗:', err);
          return { success: false, error: err.message };
        }),
        chrome.runtime.sendMessage({
          action: 'callCRMAPI',
          data: {
            method: 'getCustomerInfo',
            companyName: company,
            taxId: taxId
          }
        }).catch(err => {
          log('版更客戶 API 查詢失敗:', err);
          return { success: false, error: err.message };
        }),
        chrome.runtime.sendMessage({
          action: 'callCRMAPI',
          data: {
            method: 'getCustomRecords',
            companyName: company,
            taxId: taxId
          }
        }).catch(err => {
          log('客製紀錄 API 查詢失敗:', err);
          return { success: false, error: err.message };
        })
      ]);

      // 提取結果
      const contacts = contactsResult.success ? contactsResult.data : null;
      const customerInfo = customerInfoResult.success ? customerInfoResult.data : null;
      const customRecords = customRecordsResult.success ? customRecordsResult.data : null;

      log('CRM API 查詢完成:', {
        contacts: contacts ? (Array.isArray(contacts) ? contacts.length : 'object') : null,
        customerInfo: customerInfo ? (Array.isArray(customerInfo) ? customerInfo.length : 'object') : null,
        customRecords: customRecords ? (Array.isArray(customRecords) ? customRecords.length : 'object') : null
      });

      // 格式化資料
      let markdown;
      if (!contacts && !customerInfo && !customRecords) {
        markdown = formatter.formatEmptyResult(company);
      } else {
        markdown = formatter.formatCRMData({
          contacts,
          customerInfo,
          customRecords
        });
      }

      log('格式化完成，Markdown 長度:', markdown.length);

      // 發送格式化後的資料到 Background Service Worker 進行張貼
      const response = await chrome.runtime.sendMessage({
        action: 'addComment',
        data: {
          issueKey,
          markdown,
          jiraApiToken: settings.jiraApiToken,
          jiraEmail: settings.jiraEmail,
          jiraServerUrl: jiraServer
        }
      });

      if (response && response.success) {
        // 查詢成功並已附加評論 - 保持載入狀態直到頁面刷新
        log('✅ 評論已成功附加，準備刷新頁面');
        // 確保載入狀態持續顯示直到頁面刷新
        ensureLoadingState();
        setTimeout(() => {
          window.location.reload(true);
        }, 500); // 延遲 500ms 確保 API 請求完成
        return; // 提前返回，不執行後續的錯誤處理
      } else {
        // 張貼失敗
        const errorMsg = (response && response.error) || '張貼評論失敗，請稍後再試';
        throw new Error(errorMsg);
      }
    } catch (err) {
      error('查詢 CRM 資料失敗:', err);
      
      // 顯示錯誤狀態 - 停止轉圈圈動畫（只在錯誤時才清除）
      const iconImg = button.querySelector('.btn-icon-img');
      if (iconImg) {
        iconImg.style.opacity = '0.5';
        iconImg.style.animation = '';
        iconImg.style.transform = '';
        iconImg.style.willChange = '';
        iconImg.removeAttribute('data-loading');
      } else {
        button.innerHTML = '<img src="' + getExtensionURL('icons/icon48.png') + '" alt="查詢失敗" class="btn-icon-img" style="opacity: 0.5;">';
      }
      
      // 顯示警示訊息
      alert('查詢 CRM 資料失敗：\n\n' + err.message + '\n\n請檢查：\n1. 擴充設定是否正確\n2. 網路連線是否正常\n3. Issue 標題或公司欄位是否有值');
      
      setTimeout(() => {
        button.innerHTML = originalHTML;
        button.disabled = originalDisabled;
        // 清除動畫樣式
        const icon = button.querySelector('.btn-icon-img');
        if (icon) {
          icon.style.animation = '';
          icon.style.transform = '';
          icon.style.opacity = '1';
          icon.style.willChange = '';
          icon.removeAttribute('data-loading');
        }
      }, 3000);
    }
  }

  // 全域變數：避免重複初始化和重複執行
  let isInitialized = false;
  let observerInstance = null;
  let debounceTimer = null;
  let lastCheckTime = 0;
  const DEBOUNCE_DELAY = 300; // 防抖延遲（毫秒）
  const THROTTLE_DELAY = 1000; // 節流延遲（毫秒）

  // 防抖函數
  function debounce(func, delay) {
    return function(...args) {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => func.apply(this, args), delay);
    };
  }

  // 節流函數
  function throttle(func, delay) {
    let lastCall = 0;
    return function(...args) {
      const now = Date.now();
      if (now - lastCall >= delay) {
        lastCall = now;
        func.apply(this, args);
      }
    };
  }

  // 讀取按鈕顯示設定
  async function getButtonEnabledSetting() {
    try {
      const result = await chrome.storage.sync.get(['enableQueryButton']);
      // 預設值為 true（開啟）
      return result.enableQueryButton !== undefined ? result.enableQueryButton : true;
    } catch (error) {
      log('讀取按鈕顯示設定失敗:', error);
      // 預設為開啟
      return true;
    }
  }

  // 檢查並建立按鈕（使用防抖）
  const debouncedCreateButton = debounce(async () => {
    if (!isIssuePage()) {
      return;
    }
    
    // 檢查按鈕顯示設定
    const enabled = await getButtonEnabledSetting();
    if (!enabled) {
      // 如果設定為關閉，移除現有按鈕
      const existingBtn = document.getElementById('jira-crm-query-btn');
      if (existingBtn) {
        existingBtn.remove();
      }
      return;
    }
    
    const existingBtn = document.getElementById('jira-crm-query-btn');
    
    // 更嚴格的按鈕存在性檢查
    if (existingBtn) {
      // 檢查按鈕是否真的在 DOM 中且可見
      const isInDOM = document.contains(existingBtn);
      const isVisible = existingBtn.offsetParent !== null || 
                       window.getComputedStyle(existingBtn).display !== 'none';
      const hasParent = existingBtn.parentElement !== null;
      
      if (isInDOM && hasParent && isVisible) {
        // 按鈕存在且可見，檢查是否在正確位置
        const topToolbar = findTopToolbar();
        const issueHeaderActions = findIssueHeaderActions();
        const modalHeader = findModalHeader();
        
        // 檢查按鈕父元素的穩定性
        const parentElement = existingBtn.parentElement;
        const isParentStable = parentElement && 
                               parentElement.isConnected && 
                               (parentElement === topToolbar || 
                                parentElement === issueHeaderActions || 
                                parentElement === modalHeader ||
                                parentElement.contains(topToolbar) ||
                                parentElement.contains(issueHeaderActions) ||
                                parentElement.contains(modalHeader));
        
        const isInCorrectPosition = (
          (topToolbar && topToolbar.contains(existingBtn) && topToolbar.isConnected) ||
          (issueHeaderActions && issueHeaderActions.contains(existingBtn) && issueHeaderActions.isConnected) ||
          (modalHeader && modalHeader.contains(existingBtn) && modalHeader.isConnected)
        );
        
        if (isInCorrectPosition && isParentStable) {
          // 按鈕在正確位置且父元素穩定，不需要重新建立
          log('✅ 按鈕已存在且在正確位置，跳過建立');
          return;
        }
        
        // 如果頂部工具欄存在且可用，嘗試移動按鈕
        if (topToolbar && topToolbar.isConnected && !topToolbar.contains(existingBtn)) {
          log('頂部工具欄存在且可用，移動按鈕到頂部工具欄');
          // 檢查頂部工具欄是否真的可以插入按鈕
          const canInsert = topToolbar.querySelector('button, [role="button"], a, [data-testid*="button"]') ||
                           topToolbar.children.length > 0;
          if (canInsert) {
            existingBtn.remove();
            // 使用 setTimeout 確保 DOM 更新完成
            setTimeout(() => {
              createQueryButton();
            }, 100);
            return;
          }
        }
        
        // 如果按鈕不在正確位置，但父元素穩定，可能只是位置不對，嘗試移動
        if (!isInCorrectPosition && isParentStable) {
          log('按鈕不在正確位置但父元素穩定，嘗試重新定位');
          // 不立即移除，先嘗試找到正確位置
          const targetContainer = topToolbar || issueHeaderActions || modalHeader;
          if (targetContainer && targetContainer.isConnected) {
            existingBtn.remove();
            setTimeout(() => {
              createQueryButton();
            }, 50);
            return;
          }
        }
      } else {
        // 按鈕不在 DOM 中或不可見，移除舊引用
        log('按鈕不在 DOM 中或不可見，移除舊引用');
        if (existingBtn.parentElement) {
          existingBtn.remove();
        }
      }
    }
    
    // 確保按鈕不存在後再建立
    setTimeout(() => {
      const checkBtn = document.getElementById('jira-crm-query-btn');
      if (!checkBtn || !document.contains(checkBtn)) {
        createQueryButton();
      }
    }, 50);
  }, DEBOUNCE_DELAY);

  // 初始化
  async function init() {
    // 避免重複初始化
    if (isInitialized) {
      log('⚠️ 已經初始化，跳過');
      return;
    }
    
    log('🚀 Content Script 已載入');
    log('📍 當前 URL:', window.location.href);
    log('📄 是否為 Issue 頁面:', isIssuePage());
    
    if (!isIssuePage()) {
      log('❌ 不是 Issue 頁面，退出');
      return;
    }

    // 檢查按鈕顯示設定
    const enabled = await getButtonEnabledSetting();
    if (!enabled) {
      log('按鈕顯示設定為關閉，不初始化按鈕功能');
      // 移除現有按鈕（如果存在）
      const existingBtn = document.getElementById('jira-crm-query-btn');
      if (existingBtn) {
        existingBtn.remove();
      }
      return;
    }

    isInitialized = true;

    // 立即嘗試建立按鈕（不再等待頁面載入）
    // 如果頂部工具欄不存在，會先插入到固定位置，然後用 MutationObserver 監聽並移動
    log('立即建立按鈕（不等頁面載入）...');
    createQueryButton();
    
    // 統一的 MutationObserver（合併所有觀察器，減少效能影響）
    let lastUrl = location.href;
    let lastIssueKey = getIssueKey();
    let lastHash = window.location.hash;
    
    // 使用節流來限制檢查頻率
    const throttledCheck = throttle(() => {
      const now = Date.now();
      if (now - lastCheckTime < THROTTLE_DELAY) {
        return;
      }
      lastCheckTime = now;
      
      if (!isIssuePage()) {
        return;
      }
      
      debouncedCreateButton();
    }, THROTTLE_DELAY);
    
    // 單一 MutationObserver 處理所有變化
    observerInstance = new MutationObserver((mutations) => {
      if (!isIssuePage()) {
        return;
      }
      
      let shouldCheck = false;
      let shouldMoveToTopToolbar = false;
      
      // 檢查按鈕是否在固定位置，且頂部工具欄或 modal header 是否出現
      const existingBtn = document.getElementById('jira-crm-query-btn');
      if (existingBtn && existingBtn.hasAttribute('data-fixed-position')) {
        const topToolbar = findTopToolbar();
        if (topToolbar && topToolbar.isConnected) {
          // 頂部工具欄出現了，需要移動按鈕
          shouldMoveToTopToolbar = true;
          log('✅ 偵測到頂部工具欄出現，準備移動按鈕從固定位置到頂部工具欄');
        } else if (isDashboardMode) {
          // Dashboard 模式：檢查 modal header 是否出現
          const modalHeader = findModalHeader();
          if (modalHeader && modalHeader.isConnected) {
            log('✅ Dashboard 模式：偵測到 modal header 出現，準備移動按鈕');
            // 立即移動按鈕到 modal header
            setTimeout(() => {
              const btn = document.getElementById('jira-crm-query-btn');
              if (btn && btn.hasAttribute('data-fixed-position') && modalHeader.isConnected) {
                log('移動按鈕到 modal header...');
                btn.style.position = '';
                btn.style.top = '';
                btn.style.right = '';
                btn.style.zIndex = '';
                btn.removeAttribute('data-fixed-position');
                
                const containerStyle = window.getComputedStyle(modalHeader);
                if (containerStyle.display !== 'flex' && containerStyle.display !== 'inline-flex') {
                  modalHeader.style.display = 'flex';
                  modalHeader.style.alignItems = 'center';
                  modalHeader.style.justifyContent = 'flex-end';
                  modalHeader.style.gap = '8px';
                } else {
                  modalHeader.style.justifyContent = 'flex-end';
                }
                
                btn.remove();
                modalHeader.appendChild(btn);
                log('✅ 按鈕已成功移動到 modal header');
              }
            }, 50);
          }
        }
      }
      
      // 如果需要移動按鈕，立即處理（不使用節流）
      if (shouldMoveToTopToolbar) {
        const btn = document.getElementById('jira-crm-query-btn');
        const toolbar = findTopToolbar();
        if (btn && toolbar && btn.hasAttribute('data-fixed-position')) {
          log('移動按鈕到頂部工具欄...');
          // 移除固定位置的樣式
          btn.style.position = '';
          btn.style.top = '';
          btn.style.right = '';
          btn.style.zIndex = '';
          btn.removeAttribute('data-fixed-position');
          
          // 設定按鈕樣式以適應頂部工具欄
          btn.style.marginLeft = 'auto';
          btn.style.marginRight = '0';
          btn.style.height = '32px';
          btn.style.width = '32px';
          btn.style.display = 'inline-flex';
          btn.style.alignItems = 'center';
          btn.style.justifyContent = 'center';
          btn.style.flexShrink = '0';
          
          // 確保容器使用 flexbox
          const containerStyle = window.getComputedStyle(toolbar);
          if (containerStyle.display !== 'flex' && containerStyle.display !== 'inline-flex') {
            toolbar.style.display = 'flex';
            toolbar.style.alignItems = 'center';
            toolbar.style.justifyContent = 'space-between';
            toolbar.style.gap = '8px';
          } else {
            const currentJustify = containerStyle.justifyContent;
            if (currentJustify !== 'space-between' && currentJustify !== 'flex-end') {
              toolbar.style.justifyContent = 'space-between';
            }
          }
          
          // 移動按鈕到頂部工具欄
          btn.remove();
          toolbar.appendChild(btn);
          log('✅ 按鈕已成功移動到頂部工具欄');
        }
        return; // 移動完成後直接返回，不需要執行其他檢查
      }
      
      // 檢查 URL 或 Issue Key 是否變化
      const currentUrl = location.href;
      const currentIssueKey = getIssueKey();
      const currentHash = window.location.hash;
      
      if (currentUrl !== lastUrl || currentIssueKey !== lastIssueKey || currentHash !== lastHash) {
        lastUrl = currentUrl;
        lastIssueKey = currentIssueKey;
        lastHash = currentHash;
        shouldCheck = true;
        log('URL/Issue Key/Hash 變化，準備檢查按鈕...');
      }
      
      // 檢查是否為 Dashboard 模式
      let isDashboardMode = false;
      try {
        if (window.location && window.location.pathname) {
          isDashboardMode = window.location.pathname.includes('/boards/') || 
                           window.location.pathname.includes('/jira/software/');
        }
      } catch (err) {
        // 忽略錯誤
      }
      
      // 檢查是否有相關的 DOM 變化
      for (const mutation of mutations) {
        // 只檢查新增的節點（減少檢查次數）
        if (mutation.addedNodes.length > 0) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === 1) { // Element node
              // 忽略我們自己插入的按鈕
              if (node.id === 'jira-crm-query-btn' || node.querySelector && node.querySelector('#jira-crm-query-btn')) {
                continue;
              }
              
              // 檢查是否為頂部工具欄（優先檢查）
              if (node.matches && node.matches('[data-testid="issue.views.issue-base.foundation.breadcrumbs.breadcrumb-current-issue-container"]')) {
                shouldMoveToTopToolbar = true;
                break;
              }
              
              // 檢查是否包含頂部工具欄
              if (node.querySelector && node.querySelector('[data-testid="issue.views.issue-base.foundation.breadcrumbs.breadcrumb-current-issue-container"]')) {
                shouldMoveToTopToolbar = true;
                break;
              }
              
              // Dashboard 模式：優先檢查 modal/dialog 的出現
              if (isDashboardMode) {
                // 檢查是否為 dialog 或包含 dialog
                const isDialog = node.matches && node.matches('[role="dialog"]');
                const containsDialog = node.querySelector && node.querySelector('[role="dialog"]');
                const isIssueView = node.matches && (node.matches('[data-testid*="issue-view"]') || node.matches('[data-testid*="issue.views"]'));
                const containsIssueView = node.querySelector && (node.querySelector('[data-testid*="issue-view"]') || node.querySelector('[data-testid*="issue.views"]'));
                
                if (isDialog || containsDialog || isIssueView || containsIssueView) {
                  // 進一步檢查是否為 Issue modal
                  const dialogElement = isDialog ? node : (containsDialog ? node.querySelector('[role="dialog"]') : null);
                  const issueElement = isIssueView ? node : (containsIssueView ? (node.querySelector('[data-testid*="issue-view"]') || node.querySelector('[data-testid*="issue.views"]')) : null);
                  
                  const targetElement = dialogElement || issueElement || node;
                  
                  // 檢查是否包含 Issue 相關內容
                  const hasIssueContent = targetElement.querySelector('[data-testid*="issue"]') ||
                                        targetElement.textContent?.match(/[A-Z]+-\d+/) ||
                                        (window.location.search.includes('selectedIssue=') || window.location.hash.includes('selectedIssue='));
                  
                  if (hasIssueContent) {
                    log('✅ Dashboard 模式：偵測到 Issue modal 出現，立即觸發按鈕插入');
                    // 立即觸發按鈕插入（不使用防抖）
                    setTimeout(() => {
                      if (isIssuePage()) {
                        createQueryButton();
                      }
                    }, 50); // 短延遲確保 DOM 已更新
                    shouldCheck = true;
                    break;
                  }
                }
              }
              
              // 檢查是否為相關元素（使用更精確的選擇器）
              if (node.matches && (
                node.matches('[role="dialog"]') ||
                node.matches('[data-testid*="issue-header"]') ||
                node.matches('[data-testid*="issue-header-actions"]') ||
                node.matches('[data-testid*="issue-view"]') ||
                node.matches('[data-testid*="issue.views"]')
              )) {
                shouldCheck = true;
                break;
              }
              
              // 檢查是否包含相關元素
              if (node.querySelector && (
                node.querySelector('[role="dialog"]') ||
                node.querySelector('[data-testid*="issue-header"]') ||
                node.querySelector('[data-testid*="issue-header-actions"]')
              )) {
                shouldCheck = true;
                break;
              }
            }
          }
          if (shouldMoveToTopToolbar || shouldCheck) break;
        }
        
        // 檢查是否有節點被移除（但忽略我們自己的按鈕被移除的情況）
        if (mutation.removedNodes.length > 0) {
          for (const node of mutation.removedNodes) {
            if (node.nodeType === 1 && node.id === 'jira-crm-query-btn') {
              // 我們的按鈕被移除了，需要重新建立
              shouldCheck = true;
              break;
            }
          }
        }
        
        // 只檢查標題列相關的屬性變化
        if (mutation.type === 'attributes' && mutation.target) {
          const target = mutation.target;
          if (target.matches && (
            target.matches('[data-testid*="issue-header"]') ||
            target.matches('[data-testid*="issue-header-actions"]') ||
            target.matches('[data-testid="issue.views.issue-base.foundation.breadcrumbs.breadcrumb-current-issue-container"]')
          )) {
            shouldCheck = true;
            break;
          }
        }
        
        // Dashboard 模式：檢查 modal header 是否出現
        if (isDashboardMode && mutation.addedNodes.length > 0) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === 1) {
              // 檢查是否為 modal header 或包含 modal header
              const isModalHeader = node.matches && (
                node.matches('[data-testid*="issue-header"]') ||
                node.matches('[data-testid*="header"]') ||
                node.matches('header')
              );
              const containsModalHeader = node.querySelector && (
                node.querySelector('[data-testid*="issue-header"]') ||
                node.querySelector('[data-testid*="header"]') ||
                node.querySelector('header')
              );
              
              if (isModalHeader || containsModalHeader) {
                // 檢查按鈕是否在固定位置
                const btn = document.getElementById('jira-crm-query-btn');
                if (btn && btn.hasAttribute('data-fixed-position')) {
                  log('✅ Dashboard 模式：偵測到 modal header 出現，準備移動按鈕');
                  setTimeout(() => {
                    const modalHeader = findModalHeader();
                    if (modalHeader && modalHeader.isConnected && btn.hasAttribute('data-fixed-position')) {
                      btn.style.position = '';
                      btn.style.top = '';
                      btn.style.right = '';
                      btn.style.zIndex = '';
                      btn.removeAttribute('data-fixed-position');
                      
                      const containerStyle = window.getComputedStyle(modalHeader);
                      if (containerStyle.display !== 'flex' && containerStyle.display !== 'inline-flex') {
                        modalHeader.style.display = 'flex';
                        modalHeader.style.alignItems = 'center';
                        modalHeader.style.justifyContent = 'flex-end';
                        modalHeader.style.gap = '8px';
                      } else {
                        modalHeader.style.justifyContent = 'flex-end';
                      }
                      
                      btn.remove();
                      modalHeader.appendChild(btn);
                      log('✅ 按鈕已成功移動到 modal header');
                    }
                  }, 50);
                }
                break;
              }
            }
          }
        }
      }
      
      // 如果偵測到頂部工具欄出現，優先處理移動
      if (shouldMoveToTopToolbar) {
        const btn = document.getElementById('jira-crm-query-btn');
        const toolbar = findTopToolbar();
        if (btn && toolbar && btn.hasAttribute('data-fixed-position')) {
          log('移動按鈕到頂部工具欄...');
          btn.style.position = '';
          btn.style.top = '';
          btn.style.right = '';
          btn.style.zIndex = '';
          btn.removeAttribute('data-fixed-position');
          
          btn.style.marginLeft = 'auto';
          btn.style.marginRight = '0';
          btn.style.height = '32px';
          btn.style.width = '32px';
          btn.style.display = 'inline-flex';
          btn.style.alignItems = 'center';
          btn.style.justifyContent = 'center';
          btn.style.flexShrink = '0';
          
          const containerStyle = window.getComputedStyle(toolbar);
          if (containerStyle.display !== 'flex' && containerStyle.display !== 'inline-flex') {
            toolbar.style.display = 'flex';
            toolbar.style.alignItems = 'center';
            toolbar.style.justifyContent = 'space-between';
            toolbar.style.gap = '8px';
          } else {
            const currentJustify = containerStyle.justifyContent;
            if (currentJustify !== 'space-between' && currentJustify !== 'flex-end') {
              toolbar.style.justifyContent = 'space-between';
            }
          }
          
          btn.remove();
          toolbar.appendChild(btn);
          log('✅ 按鈕已成功移動到頂部工具欄');
        }
        return;
      }
      
      if (shouldCheck) {
        throttledCheck();
      }
    });
    
    // 只監聽必要的變化（減少監聽範圍）
    let isDashboardMode = false;
    try {
      if (window.location && window.location.pathname) {
        isDashboardMode = window.location.pathname.includes('/boards/') || 
                         window.location.pathname.includes('/jira/software/');
      }
    } catch (err) {
      log('檢查 Dashboard 模式時發生錯誤（已忽略）:', err);
      isDashboardMode = false; // 預設為非 Dashboard 模式
    }
    
    if (isDashboardMode) {
      // Dashboard 模式：監聽整個 body（因為 modal 可能在任何地方）
      observerInstance.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'data-testid'] // 只監聽必要的屬性
      });
    } else {
      // 一般模式：監聽 body 的子樹變化（需要監聽頂部工具欄的出現）
      observerInstance.observe(document.body, {
        childList: true,
        subtree: true, // 改為 true，以便監聽頂部工具欄的出現
        attributes: true,
        attributeFilter: ['class', 'data-testid'] // 監聽 data-testid 變化，以便偵測頂部工具欄
      });
    }
    
    // 監聽 URL 變化事件（使用事件監聽器，比 MutationObserver 更高效）
    window.addEventListener('hashchange', debouncedCreateButton);
    window.addEventListener('popstate', debouncedCreateButton);

    // 注意：MutationObserver 已經在上面統一處理，這裡不需要額外的觀察器
  }

  // 等待 DOM 載入完成後啟動（避免重複初始化）
  function startInit() {
    if (isInitialized) {
      return;
    }
    
    log('🔧 準備初始化，readyState:', document.readyState);
    
    if (document.readyState === 'loading') {
      log('⏳ 等待 DOMContentLoaded...');
      document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
      log('✅ DOM 已載入，直接啟動');
      // DOM 已經載入完成，直接啟動
      init();
    }
  }

  // 立即啟動（不等待）
  startInit();
  
    // 監聽頁面可見性變化（處理 SPA 路由，使用防抖）
  document.addEventListener('visibilitychange', debounce(() => {
    if (!document.hidden && isIssuePage() && !isInitialized) {
      log('👁️ 頁面變為可見，檢查按鈕...');
      init();
    } else if (!document.hidden && isIssuePage()) {
      // 如果已經初始化，只檢查按鈕是否存在
      debouncedCreateButton();
    }
  }, DEBOUNCE_DELAY));

  // 監聽 chrome.storage 變化事件
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'sync' && changes.enableQueryButton) {
      const enabled = changes.enableQueryButton.newValue !== undefined ? 
                     changes.enableQueryButton.newValue : true;
      log('按鈕顯示設定已改變:', enabled);
      
      if (enabled) {
        // 設定變為開啟，重新建立按鈕
        log('設定變為開啟，重新建立按鈕');
        if (isIssuePage()) {
          createQueryButton();
        }
      } else {
        // 設定變為關閉，移除按鈕
        log('設定變為關閉，移除按鈕');
        const existingBtn = document.getElementById('jira-crm-query-btn');
        if (existingBtn) {
          existingBtn.remove();
        }
        // 重置初始化狀態，以便下次開啟時能重新初始化
        isInitialized = false;
      }
    }
  });

  // 監聽來自 popup 的訊息
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'buttonSettingChanged') {
      const enabled = message.enabled !== undefined ? message.enabled : true;
      log('收到按鈕設定改變訊息:', enabled);
      
      if (enabled) {
        // 設定變為開啟，重新建立按鈕
        log('設定變為開啟，重新建立按鈕');
        if (isIssuePage()) {
          createQueryButton();
        }
      } else {
        // 設定變為關閉，移除按鈕
        log('設定變為關閉，移除按鈕');
        const existingBtn = document.getElementById('jira-crm-query-btn');
        if (existingBtn) {
          existingBtn.remove();
        }
        // 重置初始化狀態
        isInitialized = false;
      }
      
      sendResponse({ success: true });
      return true;
    }
  });

  // ========== Dashboard 標籤狀態管理功能 ==========
  
  // 標籤狀態定義
  const LABEL_CONFIG = {
    '請求連線': { color: 'rgba(255, 140, 0, 0.15)', icon: '💻', block: 'left' },
    '顧問回應': { color: 'rgba(222, 53, 11, 0.15)', icon: '👤', block: 'left' },
    '工程回應': { color: 'rgba(0, 82, 204, 0.15)', icon: '🔧', block: 'right' },
    '連線已開': { color: 'rgba(54, 179, 126, 0.15)', icon: '🟢', block: 'right' }
  };

  // 互斥規則
  const MUTUAL_EXCLUSION = {
    '請求連線': ['連線已開'],
    '連線已開': ['請求連線'],
    '顧問回應': ['工程回應'],
    '工程回應': ['顧問回應']
  };

  // 標籤管理相關變數
  let labelManagerInitialized = false;
  let labelManagerObserver = null;
  const processedCards = new WeakSet();
  const processedIssueKeys = new Map(); // issueKey -> card，用於追蹤已處理的卡片
  let isProcessing = false; // 標記是否正在處理卡片，防止重複執行

  // 從卡片元素中提取 Issue Key
  function extractIssueKeyFromCard(card) {
    // 方法1: 從 data-issue-key 屬性
    const dataKey = card.getAttribute('data-issue-key') || 
                   card.getAttribute('data-testid')?.match(/([A-Z]+-\d+)/)?.[1];
    if (dataKey) {
      return dataKey;
    }

    // 方法2: 從卡片文字內容中匹配
    const textContent = card.textContent || '';
    const keyMatch = textContent.match(/([A-Z]+-\d+)/);
    if (keyMatch) {
      return keyMatch[1];
    }

    // 方法3: 從卡片連結的 href 屬性
    const link = card.querySelector('a[href*="/browse/"], a[href*="selectedIssue="]');
    if (link) {
      const href = link.getAttribute('href') || '';
      const browseMatch = href.match(/\/browse\/([A-Z]+-\d+)/);
      if (browseMatch) {
        return browseMatch[1];
      }
      const selectedMatch = href.match(/selectedIssue=([A-Z]+-\d+)/);
      if (selectedMatch) {
        return selectedMatch[1];
      }
    }

    return null;
  }

  // 取得 Issue 的 labels
  async function getIssueLabels(issueKey) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'getIssueLabels',
        data: { issueKey }
      });

      if (response && response.success) {
        return response.data || [];
      } else {
        log('取得 labels 失敗:', response?.error);
        return [];
      }
    } catch (error) {
      error('取得 Issue labels 時發生錯誤:', error);
      return [];
    }
  }

  // 取得標籤圖示
  function getLabelIcon(labelName) {
    return LABEL_CONFIG[labelName]?.icon || '';
  }

  // 計算左右區塊的顏色
  function calculateBlockColors(labels) {
    const leftLabels = labels.filter(label => LABEL_CONFIG[label]?.block === 'left');
    const rightLabels = labels.filter(label => LABEL_CONFIG[label]?.block === 'right');

    let leftColor = null;
    let rightColor = null;

    // 計算左邊區塊顏色
    if (leftLabels.length > 0) {
      if (leftLabels.length === 1) {
        leftColor = LABEL_CONFIG[leftLabels[0]].color;
      } else {
        // 多個標籤，使用漸層或混合色
        const colors = leftLabels.map(label => LABEL_CONFIG[label].color);
        // 使用第一個顏色作為主要顏色（可以改為漸層）
        leftColor = colors[0];
      }
    }

    // 計算右邊區塊顏色
    if (rightLabels.length > 0) {
      if (rightLabels.length === 1) {
        rightColor = LABEL_CONFIG[rightLabels[0]].color;
      } else {
        // 多個標籤，使用漸層或混合色
        const colors = rightLabels.map(label => LABEL_CONFIG[label].color);
        // 使用第一個顏色作為主要顏色（可以改為漸層）
        rightColor = colors[0];
      }
    }

    return { leftColor, rightColor, leftLabels, rightLabels };
  }

  // 暫時禁用 MutationObserver 的輔助函數
  function withObserverDisabled(callback) {
    let wasObserving = false;
    if (labelManagerObserver) {
      wasObserving = true;
      labelManagerObserver.disconnect();
    }
    
    try {
      return callback();
    } finally {
      if (wasObserving && labelManagerObserver) {
        labelManagerObserver.observe(document.body, {
          childList: true,
          subtree: true
        });
      }
    }
  }

  // 應用標籤樣式到卡片
  function applyLabelStyles(card, labels) {
    // 在修改 DOM 時暫時禁用 MutationObserver，避免觸發循環
    return withObserverDisabled(() => {
    // 移除舊的樣式類別
    card.classList.remove(
      'jira-crm-label-left-orange',
      'jira-crm-label-left-red',
      'jira-crm-label-left-orange-red',
      'jira-crm-label-right-blue',
      'jira-crm-label-right-green',
      'jira-crm-label-right-blue-green',
      'jira-crm-label-both'
    );

    const { leftColor, rightColor, leftLabels, rightLabels } = calculateBlockColors(labels);

    // 移除舊的狀態圖示
    const oldIcons = card.querySelectorAll('.jira-crm-label-status-icons');
    oldIcons.forEach(icon => icon.remove());

    // 如果沒有標籤，移除所有樣式
    if (labels.length === 0) {
      card.style.removeProperty('background');
      card.style.removeProperty('background-image');
      card.style.removeProperty('background-color');
      return;
    }

    // 顯示狀態圖示
    const statusIcons = document.createElement('div');
    statusIcons.className = 'jira-crm-label-status-icons';
    const icons = labels.map(label => getLabelIcon(label)).filter(icon => icon).join('');
    if (icons) {
      statusIcons.textContent = icons;
      statusIcons.title = labels.join(', ');
      // 將圖示插入到卡片標題附近或右上角
      const cardHeader = card.querySelector('[data-testid*="issue-card-title"], .js-issue-card-title, h3, h4') || 
                        card.querySelector('[class*="title"]') ||
                        card.firstElementChild;
      if (cardHeader) {
        cardHeader.appendChild(statusIcons);
      } else {
        card.insertBefore(statusIcons, card.firstChild);
      }
    }

    // 應用左右分區顏色
    // 使用 background-image 和 setProperty 設定樣式，並加上 !important
    if (leftColor && rightColor) {
      // 兩個區塊都有顏色，使用漸層
      const gradientValue = `linear-gradient(to right, ${leftColor} 50%, ${rightColor} 50%)`;
      card.style.setProperty('background-image', gradientValue, 'important');
      card.style.setProperty('background-color', 'transparent', 'important');
      card.classList.add('jira-crm-label-both');
    } else if (leftColor) {
      // 只有左邊區塊
      const gradientValue = `linear-gradient(to right, ${leftColor} 50%, transparent 50%)`;
      card.style.setProperty('background-image', gradientValue, 'important');
      card.style.setProperty('background-color', 'transparent', 'important');
      if (leftLabels.includes('請求連線') && leftLabels.includes('顧問回應')) {
        card.classList.add('jira-crm-label-left-orange-red');
      } else if (leftLabels.includes('請求連線')) {
        card.classList.add('jira-crm-label-left-orange');
      } else if (leftLabels.includes('顧問回應')) {
        card.classList.add('jira-crm-label-left-red');
      }
    } else if (rightColor) {
      // 只有右邊區塊
      const gradientValue = `linear-gradient(to right, transparent 50%, ${rightColor} 50%)`;
      card.style.setProperty('background-image', gradientValue, 'important');
      card.style.setProperty('background-color', 'transparent', 'important');
      if (rightLabels.includes('工程回應') && rightLabels.includes('連線已開')) {
        card.classList.add('jira-crm-label-right-blue-green');
      } else if (rightLabels.includes('工程回應')) {
        card.classList.add('jira-crm-label-right-blue');
      } else if (rightLabels.includes('連線已開')) {
        card.classList.add('jira-crm-label-right-green');
      }
    }
    });
  }

  // 偵測 Dashboard 卡片
  function detectDashboardCards() {
    const cardSelectors = [
      '[data-testid*="issue-card"]',
      '[data-testid*="card"]',
      '.js-issue-card',
      '[class*="IssueCard"]',
      '[class*="issue-card"]'
    ];

    const cards = [];
    const seenIssueKeys = new Set(); // 用於追蹤本次檢測中已看到的 Issue Key
    
    for (const selector of cardSelectors) {
      const found = document.querySelectorAll(selector);
      if (found.length > 0) {
        found.forEach(card => {
          // 先檢查 WeakSet（快速檢查）
          if (processedCards.has(card)) {
            return;
          }
          
          // 提取 Issue Key 並檢查是否已處理
          const issueKey = extractIssueKeyFromCard(card);
          if (issueKey) {
            // 檢查是否已經處理過
            if (processedIssueKeys.has(issueKey)) {
              return;
            }
            // 檢查本次檢測中是否已經看到過
            if (seenIssueKeys.has(issueKey)) {
              return;
            }
            seenIssueKeys.add(issueKey);
          }
          
          cards.push(card);
        });
      }
    }

    return cards;
  }

  // 處理單個卡片
  async function processCard(card) {
    // 先檢查 WeakSet（快速檢查）
    if (processedCards.has(card)) {
      return;
    }

    const issueKey = extractIssueKeyFromCard(card);
    if (!issueKey) {
      log('無法從卡片提取 Issue Key:', card);
      return;
    }

    // 檢查該 Issue Key 是否已經處理過
    if (processedIssueKeys.has(issueKey)) {
      const existingCard = processedIssueKeys.get(issueKey);
      // 如果卡片元素相同，跳過
      if (existingCard === card) {
        processedCards.add(card);
        return;
      }
      // 如果不同（可能是卡片重新渲染），移除舊的按鈕
      log('檢測到 Issue Key 重複，移除舊的按鈕:', issueKey);
      const oldWrapper = existingCard.querySelector('.jira-crm-label-toggle-wrapper');
      if (oldWrapper) {
        oldWrapper.remove();
      }
      // 從 WeakSet 中移除舊卡片（如果可能）
      processedCards.delete(existingCard);
    }

    // 標記為已處理
    processedCards.add(card);
    processedIssueKeys.set(issueKey, card);
    log('處理卡片:', issueKey);

    // 取得 labels
    const labels = await getIssueLabels(issueKey);
    log('卡片 labels:', issueKey, labels);

    // 應用樣式
    applyLabelStyles(card, labels);

    // 創建切換按鈕
    createLabelToggleButtons(card, issueKey, labels);
  }

  // 處理所有卡片
  async function processAllCards() {
    // 如果正在處理，跳過此次處理
    if (isProcessing) {
      log('正在處理中，跳過此次處理');
      return;
    }
    
    isProcessing = true;
    try {
      const cards = detectDashboardCards();
      log('偵測到卡片數量:', cards.length);

      for (const card of cards) {
        await processCard(card);
      }
    } finally {
      isProcessing = false;
    }
  }

  // 創建標籤切換按鈕
  function createLabelToggleButtons(card, issueKey, currentLabels) {
    // 在修改 DOM 時暫時禁用 MutationObserver，避免觸發循環
    return withObserverDisabled(() => {
    // 移除所有可能的按鈕元素，確保沒有殘留
    const oldWrappers = card.querySelectorAll('.jira-crm-label-toggle-wrapper');
    oldWrappers.forEach(wrapper => wrapper.remove());
    
    // 也移除可能的殘留元素（如果 wrapper 沒有被正確移除）
    const oldButtons = card.querySelectorAll('.jira-crm-label-toggle-main-btn, .jira-crm-rabbit-icon');
    oldButtons.forEach(btn => {
      const wrapper = btn.closest('.jira-crm-label-toggle-wrapper');
      if (wrapper) {
        wrapper.remove();
      } else {
        // 如果找不到 wrapper，直接移除按鈕及其父元素
        const parent = btn.parentElement;
        if (parent && (parent.classList.contains('jira-crm-label-toggle-wrapper') || 
                       parent.classList.contains('jira-crm-label-toggle-main-btn'))) {
          parent.remove();
        } else {
          btn.remove();
        }
      }
    });
    
    // 移除可能的展開區域殘留
    const oldExpandAreas = card.querySelectorAll('.jira-crm-label-toggle-expand-area');
    oldExpandAreas.forEach(area => area.remove());

    // 創建外層容器
    const wrapper = document.createElement('div');
    wrapper.className = 'jira-crm-label-toggle-wrapper';
    wrapper.setAttribute('data-expanded', 'false');

    // 創建主按鈕（黃色兔子圖示）
    const mainButton = document.createElement('button');
    mainButton.className = 'jira-crm-label-toggle-main-btn';
    mainButton.setAttribute('data-issue-key', issueKey);
    mainButton.setAttribute('data-expanded', 'false');
    mainButton.title = '展開標籤選項';
    
    // 使用兔子圖示（優先使用 PNG，如果載入失敗則使用 JPG）
    const rabbitImg = document.createElement('img');
    rabbitImg.src = chrome.runtime.getURL('rabbitr.png');
    rabbitImg.alt = '🐰';
    rabbitImg.className = 'jira-crm-rabbit-icon';
    rabbitImg.onerror = function() {
      // 如果 PNG 載入失敗，嘗試使用 JPG
      this.src = chrome.runtime.getURL('rabbit.jpg');
      this.onerror = function() {
        // 如果都載入失敗，使用 Emoji 替代
        this.style.display = 'none';
        mainButton.textContent = '🐰';
      };
    };
    mainButton.appendChild(rabbitImg);

    // 創建展開區域（預設隱藏）
    const expandArea = document.createElement('div');
    expandArea.className = 'jira-crm-label-toggle-expand-area';
    expandArea.style.display = 'none';

    // 創建按鈕容器
    const container = document.createElement('div');
    container.className = 'jira-crm-label-toggle-container';

    // 左邊按鈕區塊
    const leftBlock = document.createElement('div');
    leftBlock.className = 'jira-crm-label-toggle-block jira-crm-label-toggle-left';
    
    // 右邊按鈕區塊
    const rightBlock = document.createElement('div');
    rightBlock.className = 'jira-crm-label-toggle-block jira-crm-label-toggle-right';

    // 創建按鈕
    Object.keys(LABEL_CONFIG).forEach(labelName => {
      const config = LABEL_CONFIG[labelName];
      const isActive = currentLabels.includes(labelName);
      
      const button = document.createElement('button');
      button.className = `jira-crm-label-toggle-btn ${isActive ? 'active' : ''}`;
      button.setAttribute('data-label', labelName);
      button.setAttribute('data-issue-key', issueKey);
      button.textContent = config.icon;
      button.title = labelName + (isActive ? ' (已設定)' : '');
      
      if (isActive) {
        button.classList.add('active');
      }

      // 添加到對應的區塊
      if (config.block === 'left') {
        leftBlock.appendChild(button);
      } else {
        rightBlock.appendChild(button);
      }
    });

    // 添加清空按鈕
    const clearButton = document.createElement('button');
    clearButton.className = 'jira-crm-label-toggle-btn jira-crm-label-toggle-clear';
    clearButton.setAttribute('data-issue-key', issueKey);
    clearButton.textContent = '×';
    clearButton.title = '清空所有標籤';
    rightBlock.appendChild(clearButton);

    container.appendChild(leftBlock);
    container.appendChild(rightBlock);
    expandArea.appendChild(container);

    wrapper.appendChild(mainButton);
    wrapper.appendChild(expandArea);

    // 主按鈕點擊事件：展開/收起
    mainButton.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      
      const isExpanded = mainButton.getAttribute('data-expanded') === 'true';
      
      if (isExpanded) {
        // 收起
        expandArea.style.display = 'none';
        mainButton.setAttribute('data-expanded', 'false');
        wrapper.setAttribute('data-expanded', 'false');
        mainButton.title = '展開標籤選項';
      } else {
        // 展開
        expandArea.style.display = 'flex';
        mainButton.setAttribute('data-expanded', 'true');
        wrapper.setAttribute('data-expanded', 'true');
        mainButton.title = '收起標籤選項';
      }
    });

    // 點擊卡片外部時收起（可選）
    const handleClickOutside = (e) => {
      if (!wrapper.contains(e.target) && mainButton.getAttribute('data-expanded') === 'true') {
        expandArea.style.display = 'none';
        mainButton.setAttribute('data-expanded', 'false');
        wrapper.setAttribute('data-expanded', 'false');
        mainButton.title = '展開標籤選項';
        document.removeEventListener('click', handleClickOutside);
      }
    };

    // 當展開時，監聽外部點擊
    mainButton.addEventListener('click', () => {
      if (mainButton.getAttribute('data-expanded') === 'true') {
        setTimeout(() => {
          document.addEventListener('click', handleClickOutside);
        }, 0);
      }
    });

    // 確保卡片本身有相對定位
    const cardStyle = window.getComputedStyle(card);
    if (cardStyle.position === 'static' || cardStyle.position === '') {
      card.style.position = 'relative';
    }
    
    // 優先直接插入到卡片本身，確保定位準確
    // 這樣可以避免因為 header 選擇器不準確導致的偏移
    card.appendChild(wrapper);
    
    // 如果卡片有 overflow 隱藏，確保按鈕不會被裁剪
    if (cardStyle.overflow === 'hidden' || cardStyle.overflowY === 'hidden') {
      // 嘗試調整 z-index 或使用其他方法
      wrapper.style.zIndex = '1000';
    }
    });
  }

  // 切換標籤
  async function toggleLabel(issueKey, labelName) {
    try {
      log('切換標籤:', issueKey, labelName);

      // 取得當前 labels
      const currentLabels = await getIssueLabels(issueKey);
      log('當前 labels:', currentLabels);

      let newLabels = [...currentLabels];

      // 檢查標籤是否已存在
      const labelIndex = newLabels.indexOf(labelName);
      
      if (labelIndex >= 0) {
        // 標籤已存在，移除它
        newLabels.splice(labelIndex, 1);
        log('移除標籤:', labelName);
      } else {
        // 標籤不存在，添加它
        newLabels.push(labelName);
        log('添加標籤:', labelName);

        // 處理互斥規則
        const exclusiveLabels = MUTUAL_EXCLUSION[labelName] || [];
        exclusiveLabels.forEach(exclusiveLabel => {
          const exclusiveIndex = newLabels.indexOf(exclusiveLabel);
          if (exclusiveIndex >= 0) {
            log('移除互斥標籤:', exclusiveLabel);
            newLabels.splice(exclusiveIndex, 1);
          }
        });
      }

      log('新的 labels:', newLabels);

      // 更新 labels
      const response = await chrome.runtime.sendMessage({
        action: 'updateIssueLabels',
        data: { issueKey, labels: newLabels }
      });

      if (response && response.success) {
        log('更新 labels 成功');
        
        // 重新處理卡片
        const cards = detectDashboardCards();
        for (const card of cards) {
          const cardIssueKey = extractIssueKeyFromCard(card);
          if (cardIssueKey === issueKey) {
            // 清除處理標記，強制重新處理
            processedCards.delete(card);
            processedIssueKeys.delete(issueKey);
            await processCard(card);
            break;
          }
        }
      } else {
        throw new Error(response?.error || '更新 labels 失敗');
      }
    } catch (error) {
      error('切換標籤時發生錯誤:', error);
      alert('切換標籤失敗：\n\n' + error.message);
    }
  }

  // 清空所有標籤
  async function clearAllLabels(issueKey) {
    try {
      log('清空所有標籤:', issueKey);

      const response = await chrome.runtime.sendMessage({
        action: 'updateIssueLabels',
        data: { issueKey, labels: [] }
      });

      if (response && response.success) {
        log('清空 labels 成功');
        
        // 重新處理卡片
        const cards = detectDashboardCards();
        for (const card of cards) {
          const cardIssueKey = extractIssueKeyFromCard(card);
          if (cardIssueKey === issueKey) {
            processedCards.delete(card);
            processedIssueKeys.delete(issueKey);
            await processCard(card);
            break;
          }
        }
      } else {
        throw new Error(response?.error || '清空 labels 失敗');
      }
    } catch (error) {
      error('清空標籤時發生錯誤:', error);
      alert('清空標籤失敗：\n\n' + error.message);
    }
  }

  // 處理按鈕點擊事件（使用事件委派）
  document.addEventListener('click', async (e) => {
    // 檢查是否點擊了主按鈕（已在 createLabelToggleButtons 中處理）
    if (e.target.closest('.jira-crm-label-toggle-main-btn')) {
      return; // 主按鈕的點擊事件已在 createLabelToggleButtons 中處理
    }

    const button = e.target.closest('.jira-crm-label-toggle-btn');
    if (!button) return;

    e.preventDefault();
    e.stopPropagation();

    const issueKey = button.getAttribute('data-issue-key');
    const labelName = button.getAttribute('data-label');

    if (!issueKey) return;

    if (button.classList.contains('jira-crm-label-toggle-clear')) {
      // 清空所有標籤
      await clearAllLabels(issueKey);
    } else if (labelName) {
      // 切換標籤
      await toggleLabel(issueKey, labelName);
    }
  });

  // 初始化 Dashboard 標籤管理器
  function initDashboardLabelManager() {
    if (labelManagerInitialized) {
      return;
    }

    // 檢查是否為 Dashboard 頁面
    const isDashboard = window.location.pathname.includes('/boards/') || 
                       window.location.pathname.includes('/jira/software/');
    
    if (!isDashboard) {
      log('不是 Dashboard 頁面，不初始化標籤管理器');
      return;
    }

    log('初始化 Dashboard 標籤管理器');
    labelManagerInitialized = true;

    // 立即處理現有卡片
    processAllCards();

    // 監聽卡片變化
    let processTimeout = null;
    labelManagerObserver = new MutationObserver((mutations) => {
      let shouldProcess = false;
      
      for (const mutation of mutations) {
        if (mutation.addedNodes.length > 0) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === 1) {
              // 更嚴格地過濾我們自己添加的元素
              // 檢查節點本身是否為我們添加的元素
              if (node.classList && (
                node.classList.contains('jira-crm-label-toggle-wrapper') ||
                node.classList.contains('jira-crm-label-toggle-container') ||
                node.classList.contains('jira-crm-label-toggle-main-btn') ||
                node.classList.contains('jira-crm-label-toggle-expand-area') ||
                node.classList.contains('jira-crm-label-status-icons') ||
                node.classList.contains('jira-crm-label-toggle-extra-wrapper') ||
                node.classList.contains('jira-crm-label-toggle-extra-options') ||
                node.classList.contains('jira-crm-label-toggle-block') ||
                node.classList.contains('jira-crm-label-toggle-btn') ||
                node.classList.contains('jira-crm-rabbit-icon')
              )) {
                continue;
              }
              
              // 檢查節點的父元素是否包含我們添加的元素
              let isOurElement = false;
              let parent = node.parentElement;
              while (parent && parent !== document.body) {
                if (parent.classList && (
                  parent.classList.contains('jira-crm-label-toggle-wrapper') ||
                  parent.classList.contains('jira-crm-label-toggle-container') ||
                  parent.classList.contains('jira-crm-label-toggle-expand-area') ||
                  parent.classList.contains('jira-crm-label-toggle-extra-wrapper') ||
                  parent.classList.contains('jira-crm-label-toggle-extra-options')
                )) {
                  // 如果父元素是我們添加的元素，標記並跳出
                  isOurElement = true;
                  break;
                }
                parent = parent.parentElement;
              }
              
              // 如果節點的父元素是我們添加的元素，跳過
              if (isOurElement) {
                continue;
              }
              
              // 檢查是否包含我們自己添加的元素
              if (node.querySelector && (
                node.querySelector('.jira-crm-label-toggle-wrapper') ||
                node.querySelector('.jira-crm-label-status-icons') ||
                node.querySelector('.jira-crm-label-toggle-main-btn') ||
                node.querySelector('.jira-crm-label-toggle-container') ||
                node.querySelector('.jira-crm-label-toggle-expand-area')
              )) {
                continue;
              }

              // 檢查是否為卡片或包含卡片
              const isCard = node.matches && (
                node.matches('[data-testid*="issue-card"]') ||
                node.matches('[data-testid*="card"]') ||
                node.matches('.js-issue-card') ||
                node.matches('[class*="IssueCard"]') ||
                node.matches('[class*="issue-card"]')
              );
              const containsCard = node.querySelector && (
                node.querySelector('[data-testid*="issue-card"]') ||
                node.querySelector('[data-testid*="card"]') ||
                node.querySelector('.js-issue-card') ||
                node.querySelector('[class*="IssueCard"]') ||
                node.querySelector('[class*="issue-card"]')
              );
              
              if (isCard || containsCard) {
                shouldProcess = true;
                break;
              }
            }
          }
          if (shouldProcess) break;
        }
      }
      
      if (shouldProcess) {
        // 使用防抖避免頻繁處理
        // 如果正在處理中，不觸發新的處理
        if (isProcessing) {
          log('正在處理中，跳過 MutationObserver 觸發');
          return;
        }
        
        if (processTimeout) {
          clearTimeout(processTimeout);
        }
        processTimeout = setTimeout(() => {
          // 再次檢查是否正在處理（防止在延遲期間開始處理）
          if (!isProcessing) {
            processAllCards();
          }
          processTimeout = null;
        }, 500); // 增加防抖時間到 500ms，減少觸發頻率
      }
    });

    // 監聽整個 body 的變化
    labelManagerObserver.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  // 在頁面載入時初始化標籤管理器
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      setTimeout(() => {
        initDashboardLabelManager();
      }, 1000);
    });
  } else {
    setTimeout(() => {
      initDashboardLabelManager();
    }, 1000);
  }
})();
