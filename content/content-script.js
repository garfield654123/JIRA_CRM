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

  // 檢查是否為 Issue 頁面
  function isIssuePage() {
    // Jira 有多種 URL 格式：
    // 1. /browse/ISSUE-KEY (傳統格式)
    // 2. /jira/software/.../selectedIssue=ISSUE-KEY (新版格式/Dashboard)
    // 3. URL 參數中包含 selectedIssue
    // 4. Dashboard modal/側邊欄開啟的 Issue
    const pathname = window.location.pathname;
    const search = window.location.search;
    const hash = window.location.hash;
    
    // 檢查 URL 格式（包含 Dashboard 頁面）
    const isUrlMatch = pathname.includes('/browse/') || 
                       search.includes('selectedIssue=') || 
                       hash.includes('selectedIssue=') ||
                       // Dashboard 頁面（即使沒有 selectedIssue，也可能有 Issue modal）
                       pathname.includes('/boards/') ||
                       pathname.includes('/jira/software/');
    
    if (isUrlMatch) {
      // 如果是 Dashboard 頁面，檢查是否有 Issue modal 或側邊欄開啟
      if (pathname.includes('/boards/') || pathname.includes('/jira/software/')) {
        // 檢查是否有 Issue modal/側邊欄
        const hasIssueModal = document.querySelector('[data-testid*="issue-view"], [data-testid*="issue.views"], [role="dialog"]:has([data-testid*="issue"]), .issue-view');
        if (hasIssueModal || search.includes('selectedIssue=') || hash.includes('selectedIssue=')) {
          log('偵測到 Dashboard 頁面中的 Issue');
          return true;
        }
        // Dashboard 頁面本身也應該顯示按鈕（當有 selectedIssue 時）
        return search.includes('selectedIssue=') || hash.includes('selectedIssue=');
      }
      return true;
    }
    
    // 檢查 Dashboard modal/側邊欄中的 Issue
    const issueModalSelectors = [
      '[data-testid*="issue-view"]',
      '[data-testid*="issue.views"]',
      '[role="dialog"]:has([data-testid*="issue"])',
      '.issue-view',
      '.jira-issue-view'
    ];
    
    for (const selector of issueModalSelectors) {
      const element = document.querySelector(selector);
      if (element) {
        // 檢查是否包含 Issue Key 格式的內容
        const issueKeyMatch = element.textContent?.match(/[A-Z]+-\d+/);
        if (issueKeyMatch) {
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
    // 方法 1: 從 URL pathname 取得 (傳統格式)
    let urlMatch = window.location.pathname.match(/\/browse\/([A-Z]+-\d+)/);
    if (urlMatch) {
      return urlMatch[1];
    }
    
    // 方法 2: 從 URL 參數取得 (新版格式/Dashboard)
    const searchParams = new URLSearchParams(window.location.search);
    const selectedIssue = searchParams.get('selectedIssue');
    if (selectedIssue) {
      return selectedIssue;
    }
    
    // 方法 3: 從 hash 取得
    const hashMatch = window.location.hash.match(/selectedIssue=([A-Z]+-\d+)/);
    if (hashMatch) {
      return hashMatch[1];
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
  function createQueryButton() {
    log('開始建立按鈕...');
    
    // 檢查按鈕是否已存在
    const existingBtn = document.getElementById('jira-crm-query-btn');
    if (existingBtn && existingBtn.parentElement && document.contains(existingBtn)) {
      log('按鈕已存在，跳過建立');
      return; // 按鈕已存在且仍在 DOM 中
    }

    // 如果按鈕存在但不在 DOM 中，移除舊的引用
    if (existingBtn) {
      log('移除舊的按鈕引用');
      existingBtn.remove();
    }

    const button = document.createElement('button');
    button.id = 'jira-crm-query-btn';
    button.className = 'jira-crm-btn';
    button.innerHTML = '<img src="' + chrome.runtime.getURL('icons/icon48.png') + '" alt="查詢 CRM 資料" class="btn-icon-img">';
    button.setAttribute('aria-label', '查詢 CRM 資料');
    button.setAttribute('title', '查詢 CRM 資料');

    // 檢查是否為 Dashboard 模式
    const isDashboardMode = window.location.pathname.includes('/boards/') || 
                            window.location.pathname.includes('/jira/software/');
    
    let inserted = false;
    
    // Dashboard 模式：優先尋找 Modal 標題列
    if (isDashboardMode) {
      log('Dashboard 模式：優先尋找 Modal 標題列...');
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
        }
        
        // 插入到標題列右側（操作按鈕區域）
        if (modalHeader.lastChild) {
          modalHeader.appendChild(button);
        } else {
          modalHeader.insertBefore(button, modalHeader.firstChild);
        }
        
        inserted = true;
        log('按鈕已插入到 Modal 標題列');
      }
    }
    
    // 如果 Dashboard 模式未找到或非 Dashboard 模式，繼續原有邏輯
    if (!inserted) {
      log('尋找 copy link 按鈕...');
      
      // 尋找 copy link 按鈕
      const copyLinkResult = findCopyLinkButton();
      
      if (copyLinkResult && copyLinkResult.button && copyLinkResult.parent) {
        log('找到 copy link 按鈕，插入到旁邊', copyLinkResult.button);
        
        const copyLinkButton = copyLinkResult.button;
        const parent = copyLinkResult.parent;
        
        // 確保父容器使用 flexbox 以便正確排列
        const parentStyle = window.getComputedStyle(parent);
        if (parentStyle.display !== 'flex' && parentStyle.display !== 'inline-flex') {
          parent.style.display = 'flex';
          parent.style.alignItems = 'center';
          parent.style.gap = '8px';
        }
        
        // 插入到 copy link 按鈕之後，並設定間距
        button.style.marginLeft = '10px'; // 與 copy link 保持間距
        
        if (copyLinkButton.nextSibling) {
          parent.insertBefore(button, copyLinkButton.nextSibling);
        } else {
          parent.appendChild(button);
        }
        
        inserted = true;
        log('按鈕已插入到 copy link 按鈕旁邊，間距 10px');
      } else {
        log('未找到 copy link 按鈕，嘗試尋找右側欄位操作區域...');
        
        // 如果找不到 copy link，嘗試找到右側欄位的操作區域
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
        } else {
          // 最後嘗試：尋找頂部操作區域
          const topActionSelectors = [
            '[data-testid*="issue-header"]',
            '[data-testid*="issue-actions"]',
            '[data-testid*="header-actions"]'
          ];
          
          for (const selector of topActionSelectors) {
            const container = document.querySelector(selector);
            if (container) {
              log('找到頂部操作區域，插入按鈕:', container);
              container.appendChild(button);
              inserted = true;
              break;
            }
          }
        }
      }
    }

    // 如果還是找不到，使用固定位置
    if (!inserted) {
      log('使用固定位置（右上角）');
      button.style.position = 'fixed';
      button.style.top = '80px';
      button.style.right = '20px';
      button.style.zIndex = '10000';
      document.body.appendChild(button);
      inserted = true;
    }

    // 綁定點擊事件
    button.addEventListener('click', handleQueryClick);
    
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
  }

  // 處理查詢按鈕點擊
  async function handleQueryClick(event) {
    event.preventDefault();
    event.stopPropagation();

    const button = event.target.closest('#jira-crm-query-btn');
    if (!button) return;

    // 儲存原始狀態
    const originalHTML = button.innerHTML;
    const originalDisabled = button.disabled;

    // 顯示載入狀態
    button.disabled = true;
    const iconImg = button.querySelector('.btn-icon-img');
    if (iconImg) {
      iconImg.style.opacity = '0.6';
      iconImg.style.animation = 'spin 1s linear infinite';
      iconImg.style.transformOrigin = 'center center';
    } else {
      button.innerHTML = '<img src="' + chrome.runtime.getURL('icons/icon48.png') + '" alt="載入中" class="btn-icon-img" style="opacity: 0.6; animation: spin 1s linear infinite; transform-origin: center center;">';
    }

    try {
      // 取得 Issue 資訊
      const issueKey = getIssueKey();
      if (!issueKey) {
        throw new Error('無法取得 Issue Key，請確認您在 Issue 頁面');
      }

      const title = getIssueTitle();
      
      // 取得設定
      const settings = await chrome.storage.sync.get(['jiraApiToken', 'jiraEmail', 'jiraDomain', 'companyFieldId']);
      
      if (!settings.jiraApiToken || !settings.jiraDomain) {
        throw new Error('請先在擴充設定中設定 Jira API Token 和 Domain');
      }

      // 取得公司欄位值
      const company = await getCompanyField(settings.companyFieldId);

      // 發送訊息到 Background Service Worker
      const response = await chrome.runtime.sendMessage({
        action: 'queryCRM',
        data: {
          issueKey,
          title,
          company,
          jiraApiToken: settings.jiraApiToken,
          jiraEmail: settings.jiraEmail,
          jiraDomain: settings.jiraDomain
        }
      });

      if (response && response.success) {
        // 查詢成功 - 停止轉圈圈動畫
        const iconImg = button.querySelector('.btn-icon-img');
        if (iconImg) {
          iconImg.style.opacity = '1';
          iconImg.style.animation = '';
          iconImg.style.transform = '';
        } else {
          button.innerHTML = '<img src="' + chrome.runtime.getURL('icons/icon48.png') + '" alt="查詢成功" class="btn-icon-img">';
        }
        // 移除底色變化，保持白色背景
        
        setTimeout(() => {
          button.innerHTML = originalHTML;
          button.disabled = originalDisabled;
          // 清除動畫樣式
          const icon = button.querySelector('.btn-icon-img');
          if (icon) {
            icon.style.animation = '';
            icon.style.transform = '';
            icon.style.opacity = '1';
          }
        }, 2000);
      } else {
        // 查詢失敗
        const errorMsg = (response && response.error) || '查詢失敗，請稍後再試';
        throw new Error(errorMsg);
      }
    } catch (err) {
      error('查詢 CRM 資料失敗:', err);
      
      // 顯示錯誤狀態 - 停止轉圈圈動畫
      const iconImg = button.querySelector('.btn-icon-img');
      if (iconImg) {
        iconImg.style.opacity = '0.5';
        iconImg.style.animation = '';
        iconImg.style.transform = '';
      } else {
        button.innerHTML = '<img src="' + chrome.runtime.getURL('icons/icon48.png') + '" alt="查詢失敗" class="btn-icon-img" style="opacity: 0.5;">';
      }
      // 移除底色變化，保持白色背景
      
      // 顯示警示訊息
      alert('查詢 CRM 資料失敗：\n\n' + error.message + '\n\n請檢查：\n1. 擴充設定是否正確\n2. 網路連線是否正常\n3. Issue 標題或公司欄位是否有值');
      
      setTimeout(() => {
        button.innerHTML = originalHTML;
        button.disabled = originalDisabled;
        // 清除動畫樣式
        const icon = button.querySelector('.btn-icon-img');
        if (icon) {
          icon.style.animation = '';
          icon.style.transform = '';
          icon.style.opacity = '1';
        }
      }, 3000);
    }
  }

  // 初始化
  function init() {
    log('🚀 Content Script 已載入');
    log('📍 當前 URL:', window.location.href);
    log('📄 是否為 Issue 頁面:', isIssuePage());
    
    if (!isIssuePage()) {
      log('❌ 不是 Issue 頁面，退出');
      return;
    }

    // 等待一下讓頁面完全載入（Dashboard 模式需要更長時間）
    const delay = window.location.pathname.includes('/boards/') || window.location.pathname.includes('/jira/software/') ? 2000 : 1500;
    setTimeout(() => {
      log('⏳ 等待頁面載入完成，準備建立按鈕...');
      createQueryButton();
    }, delay);
    
    // Dashboard 模式：額外監聽 modal 開啟
    if (window.location.pathname.includes('/boards/') || window.location.pathname.includes('/jira/software/')) {
      // 使用 MutationObserver 監聽 modal 開啟
      const modalObserver = new MutationObserver((mutations) => {
        // 檢查是否有新的 modal 元素出現
        let modalAppeared = false;
        for (const mutation of mutations) {
          if (mutation.addedNodes.length > 0) {
            for (const node of mutation.addedNodes) {
              if (node.nodeType === 1) { // Element node
                // 檢查是否為 modal 相關元素
                if (node.matches && (
                  node.matches('[role="dialog"]') ||
                  node.matches('[data-testid*="issue-view"]') ||
                  node.matches('[data-testid*="issue.views"]') ||
                  node.querySelector('[role="dialog"]') ||
                  node.querySelector('[data-testid*="issue-view"]')
                )) {
                  modalAppeared = true;
                  break;
                }
              }
            }
            if (modalAppeared) break;
          }
        }
        
        if (modalAppeared || isIssuePage()) {
          const existingBtn = document.getElementById('jira-crm-query-btn');
          // 檢查按鈕是否存在且在正確位置（modal 標題列）
          const modalHeader = findModalHeader();
          if (modalHeader && (!existingBtn || !modalHeader.contains(existingBtn))) {
            log('Dashboard modal 開啟，建立按鈕到標題列...');
            setTimeout(() => {
              createQueryButton();
            }, 800); // 增加延遲以確保 modal 完全載入
          } else if (!existingBtn || !document.contains(existingBtn)) {
            log('Dashboard modal 開啟，建立按鈕...');
            setTimeout(() => {
              createQueryButton();
            }, 800);
          }
        }
      });
      
      modalObserver.observe(document.body, {
        childList: true,
        subtree: true
      });
    }

    // 使用 MutationObserver 監聽 DOM 變化，確保按鈕在重新渲染後仍然存在
    const observer = new MutationObserver((mutations) => {
      // 檢查是否為 Issue 頁面
      if (!isIssuePage()) {
        return;
      }
      
      // 檢查按鈕是否還在 DOM 中
      const button = document.getElementById('jira-crm-query-btn');
      if (!button || !document.contains(button)) {
        // 按鈕被移除了，重新建立
        log('⚠️ 按鈕被移除，重新建立中...');
        createQueryButton();
      } else {
        // 檢查 copy link 按鈕是否還在，如果不在則重新插入
        const copyLinkResult = findCopyLinkButton();
        if (copyLinkResult && copyLinkResult.button && copyLinkResult.parent) {
          const copyLinkButton = copyLinkResult.button;
          if (!copyLinkResult.parent.contains(button)) {
            // copy link 按鈕存在但我們的按鈕不在同一容器，重新插入
            log('⚠️ copy link 按鈕容器變化，重新插入按鈕...');
            button.remove();
            createQueryButton();
          }
        } else if (!copyLinkResult && button.parentElement) {
          // copy link 按鈕消失了，但我們的按鈕還在，檢查是否在正確位置
          const rightSidebarActionArea = findRightSidebarActionArea();
          if (rightSidebarActionArea && !rightSidebarActionArea.contains(button)) {
            log('⚠️ copy link 按鈕消失，重新插入到右側欄位...');
            button.remove();
            createQueryButton();
          }
        }
      }
    });

    // 開始觀察整個文件樹的變化
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: false
    });

    // 監聽 URL 變化（Jira 使用 SPA）
    let lastUrl = location.href;
    let lastIssueKey = getIssueKey();
    
    const urlObserver = new MutationObserver(() => {
      const url = location.href;
      const currentIssueKey = getIssueKey();
      
      // 檢查 URL 或 Issue Key 是否變化
      if (url !== lastUrl || currentIssueKey !== lastIssueKey) {
        lastUrl = url;
        lastIssueKey = currentIssueKey;
        
        if (isIssuePage()) {
          log('URL 或 Issue Key 變化，重新建立按鈕...', currentIssueKey);
          setTimeout(() => {
            createQueryButton();
          }, 500);
        } else {
          // 不在 Issue 頁面，移除按鈕
          const button = document.getElementById('jira-crm-query-btn');
          if (button) {
            button.remove();
          }
        }
      }
    });

    // 監聽 URL 變化（透過觀察 location 或使用 popstate）
    urlObserver.observe(document, { 
      subtree: true, 
      childList: true 
    });

    // 也監聽 popstate 事件（瀏覽器前進/後退）
    window.addEventListener('popstate', () => {
      if (isIssuePage()) {
        setTimeout(() => {
          createQueryButton();
        }, 500);
      }
    });

    // 定期檢查（作為備用機制）
    setInterval(() => {
      if (isIssuePage()) {
        const button = document.getElementById('jira-crm-query-btn');
        if (!button || !document.contains(button)) {
          log('定期檢查：按鈕不存在，重新建立...');
          createQueryButton();
        }
      }
    }, 2000);
  }

  // 等待 DOM 載入完成後啟動
  function startInit() {
    log('🔧 準備初始化，readyState:', document.readyState);
    
    if (document.readyState === 'loading') {
      log('⏳ 等待 DOMContentLoaded...');
      document.addEventListener('DOMContentLoaded', init);
    } else {
      log('✅ DOM 已載入，直接啟動');
      // DOM 已經載入完成，直接啟動
      init();
    }
  }

  // 立即啟動（不等待）
  startInit();
  
  // 也監聽 DOMContentLoaded（以防萬一）
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      log('📦 DOMContentLoaded 事件觸發');
      setTimeout(init, 500);
    });
  }
  
  // 監聽頁面完全載入
  window.addEventListener('load', () => {
    log('📦 window.load 事件觸發');
    setTimeout(init, 500);
  });
  
  // 在頁面可見時也嘗試初始化（處理 SPA 路由）
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isIssuePage()) {
      log('👁️ 頁面變為可見，檢查按鈕...');
      setTimeout(init, 500);
    }
  });
})();
