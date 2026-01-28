// Options Page 邏輯
(function () {
  'use strict';

  // === 基本設定相關元素 ===
  const form = document.getElementById('settingsForm');
  const jiraServerUrlInput = document.getElementById('jiraServerUrl');
  const jiraEmailInput = document.getElementById('jiraEmail');
  const jiraApiTokenInput = document.getElementById('jiraApiToken');
  const proxyServerUrlInput = document.getElementById('proxyServerUrl');
  const companyFieldIdInput = document.getElementById('companyFieldId');
  const testConnectionBtn = document.getElementById('testConnection');
  const resetBtn = document.getElementById('resetSettings');
  const statusMessage = document.getElementById('statusMessage');

  // === 客戶欄位相關元素 ===
  const customerFieldIdInput = document.getElementById('customerFieldId');
  const issueKeyInput = document.getElementById('issueKey');
  const updateCustomerDataBtn = document.getElementById('updateCustomerData');
  const exportCustomerDataBtn = document.getElementById('exportCustomerData');
  const customerStatusMessage = document.getElementById('customerStatusMessage');
  const customerDataStats = document.getElementById('customerDataStats');
  const progressContainer = document.getElementById('progressContainer');
  const progressText = document.getElementById('progressText');
  const progressFill = document.getElementById('progressFill');
  const statTotal = document.getElementById('statTotal');
  const statWithTaxId = document.getElementById('statWithTaxId');
  const statWithoutTaxId = document.getElementById('statWithoutTaxId');
  const lastUpdated = document.getElementById('lastUpdated');
  const companyListContainer = document.getElementById('companyListContainer');
  const companyList = document.getElementById('companyList');
  const companyListSummary = document.getElementById('companyListSummary');
  const emptyState = document.getElementById('emptyState');
  const searchContainer = document.getElementById('searchContainer');
  const companySearchInput = document.getElementById('companySearchInput');
  const clearSearchBtn = document.getElementById('clearSearchBtn');
  const searchResultCount = document.getElementById('searchResultCount');
  const searchResultText = document.getElementById('searchResultText');
  
  // === CRM 查詢相關元素 ===
  const crmSearchInput = document.getElementById('crmSearchInput');
  const crmSearchBtn = document.getElementById('crmSearchBtn');
  const crmResultContainer = document.getElementById('crmResultContainer');
  const crmLoading = document.getElementById('crmLoading');
  const crmResultContent = document.getElementById('crmResultContent');
  const crmFAESection = document.getElementById('crmFAESection');
  const crmFAEList = document.getElementById('crmFAEList');
  const crmCSSection = document.getElementById('crmCSSection');
  const crmCSInfo = document.getElementById('crmCSInfo');
  const crmProgramsSection = document.getElementById('crmProgramsSection');
  const crmProgramsList = document.getElementById('crmProgramsList');
  const crmNoData = document.getElementById('crmNoData');
  const crmEmptyState = document.getElementById('crmEmptyState');
  const crmTestApiBtn = document.getElementById('crmTestApiBtn');
  const crmApiStatus = document.getElementById('crmApiStatus');
  
  // API 端點相關元素
  const apiEndpointContact = document.getElementById('apiEndpointContact');
  const apiEndpointCustomer = document.getElementById('apiEndpointCustomer');
  const apiEndpointCustom = document.getElementById('apiEndpointCustom');
  const apiStatusContact = document.getElementById('apiStatusContact');
  const apiStatusCustomer = document.getElementById('apiStatusCustomer');
  const apiStatusCustom = document.getElementById('apiStatusCustom');
  const apiCopyButtons = document.querySelectorAll('.api-copy-btn');

  // 載入已儲存的設定
  async function loadSettings() {
    try {
      const settings = await chrome.storage.sync.get([
        'jiraServerUrl',
        'jiraDomain', // 向後兼容：舊版設定
        'jiraEmail',
        'jiraApiToken',
        'proxyServerUrl',
        'companyFieldId',
        'customerFieldId',
        'issueKey'
      ]);

      // 優先使用 jiraServerUrl，向後兼容 jiraDomain
      if (settings.jiraServerUrl) {
        jiraServerUrlInput.value = settings.jiraServerUrl;
      } else if (settings.jiraDomain) {
        // 向後兼容：將舊格式轉換為新格式
        jiraServerUrlInput.value = `https://${settings.jiraDomain}`;
      }
      if (settings.jiraEmail) {
        jiraEmailInput.value = settings.jiraEmail;
      }
      if (settings.jiraApiToken) {
        jiraApiTokenInput.value = settings.jiraApiToken;
      }
      if (settings.proxyServerUrl) {
        proxyServerUrlInput.value = settings.proxyServerUrl;
      }
      if (settings.companyFieldId) {
        companyFieldIdInput.value = settings.companyFieldId;
      } else {
        // 預設值為 customfield_12722
        companyFieldIdInput.value = 'customfield_12722';
      }
      if (settings.customerFieldId) {
        customerFieldIdInput.value = settings.customerFieldId;
      }
      if (settings.issueKey) {
        issueKeyInput.value = settings.issueKey;
      }

      // 載入客戶資料統計
      await loadCustomerDataStats();
    } catch (error) {
      console.error('載入設定失敗:', error);
      showStatus('載入設定失敗', 'error');
    }
  }

  // 顯示狀態訊息
  function showStatus(message, type = 'info') {
    statusMessage.textContent = message;
    statusMessage.className = `status-message ${type}`;
    setTimeout(() => {
      statusMessage.className = 'status-message';
    }, 5000);
  }

  // 顯示客戶欄位狀態訊息
  function showCustomerStatus(message, type = 'info') {
    customerStatusMessage.textContent = message;
    customerStatusMessage.className = `status-message ${type}`;
    if (type !== 'info') {
      setTimeout(() => {
        customerStatusMessage.className = 'status-message';
      }, 5000);
    }
  }

  // 儲存設定
  async function saveSettings() {
    const jiraServerUrl = jiraServerUrlInput.value.trim();
    const jiraEmail = jiraEmailInput.value.trim();
    const jiraApiToken = jiraApiTokenInput.value.trim();
    const proxyServerUrl = proxyServerUrlInput.value.trim();
    const companyFieldId = companyFieldIdInput.value.trim() || 'customfield_12722';
    const customerFieldId = customerFieldIdInput.value.trim();
    const issueKey = issueKeyInput.value.trim();

    if (!jiraServerUrl || !jiraEmail || !jiraApiToken) {
      showStatus('請填寫 Jira Server URL、Email 和 API Token', 'error');
      return;
    }

    // 驗證 URL 格式
    if (!jiraServerUrl.startsWith('http://') && !jiraServerUrl.startsWith('https://')) {
      showStatus('Jira Server URL 必須以 http:// 或 https:// 開頭', 'error');
      return;
    }

    try {
      await chrome.storage.sync.set({
        jiraServerUrl,
        jiraEmail,
        jiraApiToken,
        proxyServerUrl: proxyServerUrl || null,
        companyFieldId: companyFieldId || 'customfield_12722',
        customerFieldId: customerFieldId || null,
        issueKey: issueKey || null
      });

      showStatus('設定已儲存！', 'success');
    } catch (error) {
      console.error('儲存設定失敗:', error);
      showStatus('儲存設定失敗: ' + error.message, 'error');
    }
  }

  // 測試連線
  async function testConnection() {
    const jiraServerUrl = jiraServerUrlInput.value.trim();
    const jiraEmail = jiraEmailInput.value.trim();
    const jiraApiToken = jiraApiTokenInput.value.trim();

    if (!jiraServerUrl || !jiraEmail || !jiraApiToken) {
      showStatus('請先填寫 Jira Server URL、Email 和 API Token', 'error');
      return;
    }

    // 驗證 URL 格式
    if (!jiraServerUrl.startsWith('http://') && !jiraServerUrl.startsWith('https://')) {
      showStatus('Jira Server URL 必須以 http:// 或 https:// 開頭', 'error');
      return;
    }

    testConnectionBtn.disabled = true;
    testConnectionBtn.textContent = '測試中...';
    showStatus('正在測試連線...', 'info');

    try {
      // 移除結尾斜線
      const baseUrl = jiraServerUrl.replace(/\/$/, '');
      
      // 判斷是 Jira Cloud 還是 Jira Server，自動選擇 API 版本
      const isCloud = jiraServerUrl.includes('atlassian.net');
      const apiVersion = isCloud ? '3' : '2';
      
      const response = await fetch(`${baseUrl}/rest/api/${apiVersion}/myself`, {
        method: 'GET',
        headers: {
          'Authorization': `Basic ${btoa(`${jiraEmail}:${jiraApiToken}`)}`,
          'Accept': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        const serverType = isCloud ? 'Jira Cloud' : 'Jira Server';
        showStatus(`連線成功！(${serverType} API v${apiVersion}) 使用者: ${data.displayName || data.name} (${data.emailAddress || data.email || 'N/A'})`, 'success');
      } else {
        const errorText = await response.text();
        showStatus(`連線失敗: ${response.status} ${response.statusText}`, 'error');
        console.error('連線錯誤:', errorText);
      }
    } catch (error) {
      console.error('測試連線失敗:', error);
      showStatus('測試連線失敗: ' + error.message, 'error');
    } finally {
      testConnectionBtn.disabled = false;
      testConnectionBtn.textContent = '測試連線';
    }
  }

  // 重置設定
  async function resetSettings() {
    if (!confirm('確定要重置所有設定嗎？')) {
      return;
    }

    try {
      await chrome.storage.sync.clear();
      jiraServerUrlInput.value = '';
      jiraEmailInput.value = '';
      jiraApiTokenInput.value = '';
      companyFieldIdInput.value = '';
      customerFieldIdInput.value = '';
      issueKeyInput.value = '';
      showStatus('設定已重置', 'info');
    } catch (error) {
      console.error('重置設定失敗:', error);
      showStatus('重置設定失敗: ' + error.message, 'error');
    }
  }

  // === 客戶欄位相關功能 ===

  // 載入客戶資料統計
  async function loadCustomerDataStats() {
    try {
      const data = await chrome.storage.local.get('customerFieldData');
      if (data.customerFieldData) {
        displayCustomerStats(data.customerFieldData);
        exportCustomerDataBtn.disabled = false;
        // 清除搜尋框（如果有值）
        if (companySearchInput) {
          companySearchInput.value = '';
        }
      } else {
        // 如果沒有資料，顯示空狀態提示
        if (emptyState) {
          emptyState.style.display = 'block';
        }
        if (searchContainer) {
          searchContainer.style.display = 'none';
        }
      }
    } catch (error) {
      console.error('載入客戶資料統計失敗:', error);
    }
  }

  // 顯示客戶資料統計
  function displayCustomerStats(data) {
    if (!data || !data.statistics) return;

    const stats = data.statistics;
    statTotal.textContent = stats.totalOptions || 0;
    statWithTaxId.textContent = stats.withTaxId || 0;
    statWithoutTaxId.textContent = stats.withoutTaxId || 0;

    if (data.lastUpdated) {
      const date = new Date(data.lastUpdated);
      lastUpdated.textContent = `更新於 ${date.toLocaleDateString('zh-TW')} ${date.toLocaleTimeString('zh-TW')}`;
    }

    customerDataStats.style.display = 'block';

    // 顯示公司統編列表
    displayCompanyList(data);

    // 隱藏空狀態提示
    if (emptyState) {
      emptyState.style.display = 'none';
    }
  }

  // 儲存原始資料以便搜尋
  let companyDataCache = null;

  // 高亮顯示匹配的文字
  function highlightText(text, searchTerm) {
    if (!searchTerm) return text;
    
    const escapedTerm = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(${escapedTerm})`, 'gi');
    const parts = text.split(regex);
    
    return parts.map((part) => {
      // 檢查這個部分是否匹配搜尋詞（不區分大小寫）
      const partRegex = new RegExp(`^${escapedTerm}$`, 'i');
      if (partRegex.test(part)) {
        return `<span class="search-highlight">${part}</span>`;
      }
      return part;
    }).join('');
  }

  // 建立公司列表項目
  function createCompanyItem(option, searchTerm = '') {
    const item = document.createElement('div');
    item.className = 'company-item';
    item.dataset.companyName = (option.companyName || option.value || '未知').toLowerCase();
    item.dataset.taxId = (option.taxId || '').toLowerCase();
    
    const nameSpan = document.createElement('span');
    nameSpan.className = 'company-name';
    const companyName = option.companyName || option.value || '未知';
    if (searchTerm) {
      nameSpan.innerHTML = highlightText(companyName, searchTerm);
    } else {
      nameSpan.textContent = companyName;
    }
    
    item.appendChild(nameSpan);
    
    if (option.hasTaxId && option.taxId) {
      const taxIdSpan = document.createElement('span');
      taxIdSpan.className = 'company-tax-id';
      taxIdSpan.style.cursor = 'pointer';
      taxIdSpan.title = '點擊查詢 CRM 資料';
      if (searchTerm) {
        taxIdSpan.innerHTML = `統編: ${highlightText(option.taxId, searchTerm)}`;
      } else {
        taxIdSpan.textContent = `統編: ${option.taxId}`;
      }
      // 點擊統編時填入查詢框並查詢
      taxIdSpan.addEventListener('click', (e) => {
        e.stopPropagation();
        if (crmSearchInput) {
          crmSearchInput.value = option.taxId;
          performCRMQuery(option.taxId, option.companyName || option.value);
        }
      });
      item.appendChild(taxIdSpan);
    } else {
      const noTaxSpan = document.createElement('span');
      noTaxSpan.className = 'company-no-tax';
      noTaxSpan.textContent = '無統編';
      item.appendChild(noTaxSpan);
    }
    
    return item;
  }

  // 顯示公司統編列表
  function displayCompanyList(data, searchTerm = '') {
    if (!data || !data.options || data.options.length === 0) {
      companyListContainer.style.display = 'none';
      searchContainer.style.display = 'none';
      if (emptyState) {
        emptyState.style.display = 'block';
      }
      return;
    }

    // 儲存原始資料
    companyDataCache = data;

    // 排序：有統編的在前，然後按公司名稱排序
    const sortedOptions = [...data.options].sort((a, b) => {
      if (a.hasTaxId && !b.hasTaxId) return -1;
      if (!a.hasTaxId && b.hasTaxId) return 1;
      return (a.companyName || '').localeCompare(b.companyName || '', 'zh-TW');
    });

    companyList.innerHTML = '';
    
    let visibleCount = 0;
    for (const option of sortedOptions) {
      const item = createCompanyItem(option, searchTerm);
      
      // 如果有搜尋條件，檢查是否匹配
      if (searchTerm) {
        const searchLower = searchTerm.toLowerCase();
        const companyName = (option.companyName || option.value || '未知').toLowerCase();
        const taxId = (option.taxId || '').toLowerCase();
        
        if (companyName.includes(searchLower) || taxId.includes(searchLower)) {
          item.classList.remove('hidden');
          visibleCount++;
        } else {
          item.classList.add('hidden');
        }
      } else {
        visibleCount++;
      }
      
      companyList.appendChild(item);
    }

    // 更新摘要
    const withTax = data.statistics.withTaxId || 0;
    const withoutTax = data.statistics.withoutTaxId || 0;
    if (searchTerm) {
      companyListSummary.textContent = `找到 ${visibleCount} 筆結果（共 ${data.statistics.totalOptions} 家公司）`;
    } else {
      companyListSummary.textContent = `共 ${data.statistics.totalOptions} 家公司，其中 ${withTax} 家有統編，${withoutTax} 家無統編`;
    }

    companyListContainer.style.display = 'block';
    searchContainer.style.display = 'block';
  }

  // 執行搜尋
  function performSearch(searchTerm) {
    if (!companyDataCache) return;
    
    const trimmedTerm = searchTerm.trim();
    displayCompanyList(companyDataCache, trimmedTerm);
    
    // 顯示/隱藏清除按鈕
    if (trimmedTerm) {
      clearSearchBtn.style.display = 'block';
      searchResultCount.style.display = 'block';
      
      // 計算搜尋結果數量
      const visibleItems = companyList.querySelectorAll('.company-item:not(.hidden)').length;
      const totalItems = companyList.querySelectorAll('.company-item').length;
      searchResultText.textContent = `顯示 ${visibleItems} / ${totalItems} 筆結果`;
    } else {
      clearSearchBtn.style.display = 'none';
      searchResultCount.style.display = 'none';
    }
  }

  // 清除搜尋
  function clearSearch() {
    companySearchInput.value = '';
    performSearch('');
    companySearchInput.focus();
  }

  // 顯示進度
  function showProgress(show, text = '', progress = 0) {
    progressContainer.style.display = show ? 'block' : 'none';
    if (show) {
      progressText.textContent = text;
      progressFill.style.width = `${progress}%`;
    }
  }

  // 更新客戶資料
  async function updateCustomerData() {
    const jiraServerUrl = jiraServerUrlInput.value.trim();
    const jiraEmail = jiraEmailInput.value.trim();
    const jiraApiToken = jiraApiTokenInput.value.trim();
    const customerFieldId = customerFieldIdInput.value.trim();
    const issueKey = issueKeyInput.value.trim();

    if (!jiraServerUrl || !jiraEmail || !jiraApiToken) {
      showCustomerStatus('請先在上方填寫 Jira Server URL、Email 和 API Token', 'error');
      return;
    }

    updateCustomerDataBtn.disabled = true;
    updateCustomerDataBtn.textContent = '更新中...';
    showProgress(true, '準備中...', 10);
    showCustomerStatus('正在更新客戶資料...', 'info');

    try {
      // 建立抓取器實例（傳入完整 URL）
      const fetcher = new CustomerFieldFetcher(jiraServerUrl, jiraEmail, jiraApiToken);

      // 進度回調
      let progressStep = 10;
      const progressCallback = (msg) => {
        progressStep = Math.min(progressStep + 15, 90);
        showProgress(true, msg, progressStep);
      };

      // 執行抓取
      const result = await fetcher.fetchAndSave(
        '客戶名稱',
        customerFieldId || null,
        issueKey || null,
        progressCallback
      );

      // 儲存客戶欄位 ID（如果是自動偵測到的）
      if (result.fieldId && !customerFieldId) {
        customerFieldIdInput.value = result.fieldId;
        await chrome.storage.sync.set({ customerFieldId: result.fieldId });
      }

      // 儲存 Issue Key（如果提供了）
      if (issueKey) {
        await chrome.storage.sync.set({ issueKey: issueKey });
      }

      // 顯示完成
      showProgress(true, '完成！', 100);
      displayCustomerStats(result);
      exportCustomerDataBtn.disabled = false;

      showCustomerStatus(
        `更新成功！共 ${result.statistics.totalOptions} 個選項，` +
        `${result.statistics.withTaxId} 個有統編，` +
        `${result.statistics.withoutTaxId} 個無統編`,
        'success'
      );

      // 隱藏進度條
      setTimeout(() => showProgress(false), 2000);

    } catch (error) {
      console.error('更新客戶資料失敗:', error);
      showProgress(false);
      showCustomerStatus('更新失敗: ' + error.message, 'error');
    } finally {
      updateCustomerDataBtn.disabled = false;
      updateCustomerDataBtn.textContent = '🔄 更新公司統編資訊';
    }
  }

  // 匯出客戶資料為 JSON
  async function exportCustomerData() {
    try {
      const data = await chrome.storage.local.get('customerFieldData');
      if (!data.customerFieldData) {
        showCustomerStatus('沒有可匯出的資料，請先更新', 'error');
        return;
      }

      const jsonStr = JSON.stringify(data.customerFieldData, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = `jira_customer_field_options_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showCustomerStatus('JSON 檔案已下載', 'success');
    } catch (error) {
      console.error('匯出失敗:', error);
      showCustomerStatus('匯出失敗: ' + error.message, 'error');
    }
  }

  // === 事件監聽 ===
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    saveSettings();
  });

  testConnectionBtn.addEventListener('click', testConnection);
  resetBtn.addEventListener('click', resetSettings);
  updateCustomerDataBtn.addEventListener('click', updateCustomerData);
  exportCustomerDataBtn.addEventListener('click', exportCustomerData);

  // 搜尋功能事件監聽
  if (companySearchInput) {
    companySearchInput.addEventListener('input', (e) => {
      performSearch(e.target.value);
    });

    // 支援 Enter 鍵清除（可選）
    companySearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        clearSearch();
      }
    });
  }

  if (clearSearchBtn) {
    clearSearchBtn.addEventListener('click', clearSearch);
  }

  // === CRM 查詢功能 ===

  // 執行 CRM 查詢
  async function performCRMQuery(searchValue, companyName = null) {
    if (!searchValue || !searchValue.trim()) {
      showCustomerStatus('請輸入統編或公司名稱', 'error');
      return;
    }

    const trimmedValue = searchValue.trim();
    const isTaxId = /^\d{8}$/.test(trimmedValue); // 8 位數字為統編

    // 顯示載入狀態
    crmEmptyState.style.display = 'none';
    crmResultContainer.style.display = 'block';
    crmLoading.style.display = 'block';
    crmResultContent.style.display = 'none';
    crmSearchBtn.disabled = true;
    crmSearchBtn.textContent = '查詢中...';

    // 重置 API 狀態
    clearAPIStatus();

    try {
      // 檢查是否設定代理伺服器 URL
      const result = await chrome.storage.sync.get(['proxyServerUrl']);
      const proxyServerUrl = result.proxyServerUrl;
      
      if (!proxyServerUrl) {
        crmLoading.style.display = 'none';
        crmResultContent.style.display = 'block';
        crmNoData.style.display = 'block';
        crmNoData.innerHTML = `
          <div style="font-size: 48px; margin-bottom: 16px;">⚠️</div>
          <div style="font-size: 14px; line-height: 1.5;">
            請先在設定中設定代理伺服器 URL<br>
            <span style="font-size: 12px; color: #6B778C;">例如：http://localhost:5000</span>
          </div>
        `;
        crmSearchBtn.disabled = false;
        crmSearchBtn.textContent = '查詢';
        return;
      }

      const formatter = new CommentFormatter();

      // 準備查詢參數
      // 注意：所有 API 都需要統編（invoice），如果輸入的是公司名稱，無法查詢
      const companyNameParam = isTaxId ? null : trimmedValue;
      const taxIdParam = isTaxId ? trimmedValue : null;
      
      // 如果沒有統編，提示使用者
      if (!taxIdParam) {
        crmLoading.style.display = 'none';
        crmResultContent.style.display = 'block';
        crmNoData.style.display = 'block';
        crmNoData.innerHTML = `
          <div style="font-size: 48px; margin-bottom: 16px;">⚠️</div>
          <div style="font-size: 14px; line-height: 1.5;">
            請輸入統編（8位數字）進行查詢<br>
            目前輸入：${trimmedValue}<br>
            <span style="font-size: 12px; color: #6B778C;">提示：可以從中間公司列表中點擊統編快速填入</span>
          </div>
        `;
        crmSearchBtn.disabled = false;
        crmSearchBtn.textContent = '查詢';
        return;
      }

      // 分別呼叫三個 API 並追蹤狀態（透過 background script）
      const apiResults = {
        contacts: { status: 'pending', data: null, error: null },
        customerInfo: { status: 'pending', data: null, error: null },
        customRecords: { status: 'pending', data: null, error: null }
      };

      // 查詢聯絡人 API（透過 background script）
      updateAPIStatus('contact', 'pending', '查詢中...');
      try {
        const contactsResponse = await chrome.runtime.sendMessage({
          action: 'callCRMAPI',
          data: {
            method: 'getContacts',
            companyName: companyNameParam,
            taxId: taxIdParam
          }
        });
        
        if (contactsResponse && contactsResponse.success) {
          apiResults.contacts = { status: 'success', data: contactsResponse.data, error: null };
          updateAPIStatus('contact', 'success', '✅ 成功');
        } else {
          const errorMsg = contactsResponse?.error || '無回應或無統編';
          apiResults.contacts = { status: 'error', data: null, error: errorMsg };
          updateAPIStatus('contact', 'error', `❌ 失敗：${errorMsg.substring(0, 50)}`);
        }
      } catch (error) {
        const errorMsg = error.message || String(error);
        apiResults.contacts = { status: 'error', data: null, error: errorMsg };
        updateAPIStatus('contact', 'error', `❌ 失敗：${errorMsg.substring(0, 50)}`);
        console.error('聯絡人 API 錯誤:', error);
      }

      // 查詢版更客戶 API（透過 background script）
      updateAPIStatus('customer', 'pending', '查詢中...');
      try {
        const customerInfoResponse = await chrome.runtime.sendMessage({
          action: 'callCRMAPI',
          data: {
            method: 'getCustomerInfo',
            companyName: companyNameParam,
            taxId: taxIdParam
          }
        });
        
        if (customerInfoResponse && customerInfoResponse.success) {
          apiResults.customerInfo = { status: 'success', data: customerInfoResponse.data, error: null };
          updateAPIStatus('customer', 'success', '✅ 成功');
        } else {
          const errorMsg = customerInfoResponse?.error || '無回應或無統編';
          apiResults.customerInfo = { status: 'error', data: null, error: errorMsg };
          updateAPIStatus('customer', 'error', `❌ 失敗：${errorMsg.substring(0, 50)}`);
        }
      } catch (error) {
        const errorMsg = error.message || String(error);
        apiResults.customerInfo = { status: 'error', data: null, error: errorMsg };
        updateAPIStatus('customer', 'error', `❌ 失敗：${errorMsg.substring(0, 50)}`);
        console.error('版更客戶 API 錯誤:', error);
      }

      // 查詢客製紀錄 API（透過 background script）
      updateAPIStatus('custom', 'pending', '查詢中...');
      try {
        const customRecordsResponse = await chrome.runtime.sendMessage({
          action: 'callCRMAPI',
          data: {
            method: 'getCustomRecords',
            companyName: companyNameParam,
            taxId: taxIdParam
          }
        });
        
        if (customRecordsResponse && customRecordsResponse.success) {
          apiResults.customRecords = { status: 'success', data: customRecordsResponse.data, error: null };
          updateAPIStatus('custom', 'success', '✅ 成功');
        } else {
          const errorMsg = customRecordsResponse?.error || '無回應或無統編';
          apiResults.customRecords = { status: 'error', data: null, error: errorMsg };
          updateAPIStatus('custom', 'error', `❌ 失敗：${errorMsg.substring(0, 50)}`);
        }
      } catch (error) {
        const errorMsg = error.message || String(error);
        apiResults.customRecords = { status: 'error', data: null, error: errorMsg };
        updateAPIStatus('custom', 'error', `❌ 失敗：${errorMsg.substring(0, 50)}`);
        console.error('客製紀錄 API 錯誤:', error);
      }

      // 組合查詢結果
      const crmData = {
        contacts: apiResults.contacts.data,
        customerInfo: apiResults.customerInfo.data,
        customRecords: apiResults.customRecords.data
      };

      // 隱藏載入狀態
      crmLoading.style.display = 'none';
      crmResultContent.style.display = 'block';

      // 顯示結果
      displayCRMResult(crmData, formatter, trimmedValue, companyName, apiResults);

    } catch (error) {
      console.error('CRM 查詢失敗:', error);
      crmLoading.style.display = 'none';
      crmResultContent.style.display = 'block';
      crmNoData.style.display = 'block';
      crmNoData.innerHTML = `
        <div style="font-size: 48px; margin-bottom: 16px;">❌</div>
        <div style="font-size: 14px; line-height: 1.5;">
          查詢失敗：${error.message}<br>
          請檢查網路連線或 API 設定
        </div>
      `;
    } finally {
      crmSearchBtn.disabled = false;
      crmSearchBtn.textContent = '查詢';
    }
  }

  // 更新 API 狀態顯示
  function updateAPIStatus(apiType, status, message) {
    let statusElement;
    if (apiType === 'contact') {
      statusElement = apiStatusContact;
    } else if (apiType === 'customer') {
      statusElement = apiStatusCustomer;
    } else if (apiType === 'custom') {
      statusElement = apiStatusCustom;
    } else {
      return;
    }

    if (!statusElement) return;

    statusElement.textContent = message;
    statusElement.className = `api-status ${status}`;
  }

  // 清除 API 狀態
  function clearAPIStatus() {
    if (apiStatusContact) {
      apiStatusContact.textContent = '';
      apiStatusContact.className = 'api-status';
    }
    if (apiStatusCustomer) {
      apiStatusCustomer.textContent = '';
      apiStatusCustomer.className = 'api-status';
    }
    if (apiStatusCustom) {
      apiStatusCustom.textContent = '';
      apiStatusCustom.className = 'api-status';
    }
  }

  // 顯示 API 狀態摘要
  function displayAPISummary(apiResults) {
    if (!apiResults) return;

    // 更新聯絡人狀態
    if (apiResults.contacts) {
      const result = apiResults.contacts;
      if (result.status === 'success') {
        const hasData = result.data && (
          (Array.isArray(result.data) && result.data.length > 0) ||
          (typeof result.data === 'object' && Object.keys(result.data).length > 0)
        );
        if (hasData) {
          updateAPIStatus('contact', 'success', '✅ 成功 - 有資料');
        } else {
          updateAPIStatus('contact', 'warning', '⚠️ 成功但無資料');
        }
      } else if (result.status === 'error') {
        const errorMsg = result.error ? result.error.substring(0, 40) : '未知錯誤';
        updateAPIStatus('contact', 'error', `❌ 失敗：${errorMsg}${result.error && result.error.length > 40 ? '...' : ''}`);
      }
    }

    // 更新版更客戶狀態
    if (apiResults.customerInfo) {
      const result = apiResults.customerInfo;
      if (result.status === 'success') {
        const hasData = result.data && (
          (Array.isArray(result.data) && result.data.length > 0) ||
          (typeof result.data === 'object' && Object.keys(result.data).length > 0)
        );
        if (hasData) {
          updateAPIStatus('customer', 'success', '✅ 成功 - 有資料');
        } else {
          updateAPIStatus('customer', 'warning', '⚠️ 成功但無資料');
        }
      } else if (result.status === 'error') {
        const errorMsg = result.error ? result.error.substring(0, 40) : '未知錯誤';
        updateAPIStatus('customer', 'error', `❌ 失敗：${errorMsg}${result.error && result.error.length > 40 ? '...' : ''}`);
      }
    }

    // 更新客製紀錄狀態
    if (apiResults.customRecords) {
      const result = apiResults.customRecords;
      if (result.status === 'success') {
        const hasData = result.data && (
          (Array.isArray(result.data) && result.data.length > 0) ||
          (typeof result.data === 'object' && Object.keys(result.data).length > 0)
        );
        if (hasData) {
          updateAPIStatus('custom', 'success', '✅ 成功 - 有資料');
        } else {
          updateAPIStatus('custom', 'warning', '⚠️ 成功但無資料');
        }
      } else if (result.status === 'error') {
        const errorMsg = result.error ? result.error.substring(0, 40) : '未知錯誤';
        updateAPIStatus('custom', 'error', `❌ 失敗：${errorMsg}${result.error && result.error.length > 40 ? '...' : ''}`);
      }
    }
  }

  // 顯示 CRM 查詢結果
  function displayCRMResult(crmData, formatter, searchValue = '', companyName = null, apiResults = null) {
    const { contacts, customerInfo, customRecords } = crmData;

    // 顯示 API 狀態摘要
    if (apiResults) {
      displayAPISummary(apiResults);
    }

    // 檢查是否有資料
    const hasData = (contacts && (Array.isArray(contacts) ? contacts.length > 0 : true)) ||
                   (customerInfo && Object.keys(customerInfo).length > 0) ||
                   (customRecords && (Array.isArray(customRecords) ? customRecords.length > 0 : true));

    if (!hasData) {
      crmNoData.style.display = 'block';
      crmNoData.innerHTML = `
        <div style="font-size: 48px; margin-bottom: 16px;">📭</div>
        <div style="font-size: 14px; line-height: 1.5;">
          未找到相關資料<br>
          ${searchValue ? `查詢條件: ${searchValue}${companyName ? ` (${companyName})` : ''}` : ''}<br>
          <span style="font-size: 12px; color: #6B778C;">請確認統編或公司名稱是否正確</span>
        </div>
      `;
      crmFAESection.style.display = 'none';
      crmCSSection.style.display = 'none';
      crmProgramsSection.style.display = 'none';
      return;
    }

    crmNoData.style.display = 'none';

    // 顯示 FAE 工程師
    if (contacts && contacts.length > 0) {
      const faeEngineers = formatter.extractFAEEngineers(contacts);
      if (faeEngineers.length > 0) {
        crmFAEList.innerHTML = '';
        faeEngineers.forEach(engineer => {
          const item = document.createElement('div');
          item.style.padding = '8px 0';
          item.style.borderBottom = '1px solid #DFE1E6';
          let html = `<strong>${engineer.name || '未知'}</strong>`;
          if (engineer.email) html += ` <span style="color: #6B778C;">(${engineer.email})</span>`;
          if (engineer.phone) html += ` <span style="color: #6B778C;">- ${engineer.phone}</span>`;
          item.innerHTML = html;
          crmFAEList.appendChild(item);
        });
        crmFAESection.style.display = 'block';
      } else {
        crmFAESection.style.display = 'none';
      }
    } else {
      crmFAESection.style.display = 'none';
    }

    // 顯示所有人員資訊（從版更客戶 API）
    if (customerInfo) {
      const staffInfo = formatter.extractStaffInfo(customerInfo);
      crmCSInfo.innerHTML = '';
      
      let hasAnyInfo = false;
      
      // FAE 窗口
      if (staffInfo.fae) {
        const faeDiv = document.createElement('div');
        faeDiv.style.padding = '4px 0';
        faeDiv.innerHTML = `<strong>👤 FAE 窗口</strong>: ${staffInfo.fae.name}${staffInfo.fae.phone ? ` (分機: ${staffInfo.fae.phone})` : ''}`;
        crmCSInfo.appendChild(faeDiv);
        hasAnyInfo = true;
      }
      
      // 客製窗口（SA）
      if (staffInfo.sa) {
        const saDiv = document.createElement('div');
        saDiv.style.padding = '4px 0';
        saDiv.innerHTML = `<strong>🛠️ 客製窗口 (SA)</strong>: ${staffInfo.sa.name}${staffInfo.sa.phone ? ` (分機: ${staffInfo.sa.phone})` : ''}`;
        crmCSInfo.appendChild(saDiv);
        hasAnyInfo = true;
      }
      
      // 客製維運窗口
      if (staffInfo.operation) {
        const opDiv = document.createElement('div');
        opDiv.style.padding = '4px 0';
        opDiv.innerHTML = `<strong>🔧 客製維運窗口</strong>: ${staffInfo.operation.name}${staffInfo.operation.phone ? ` (分機: ${staffInfo.operation.phone})` : ''}`;
        crmCSInfo.appendChild(opDiv);
        hasAnyInfo = true;
      }
      
      // 客服顧問
      if (staffInfo.customerService) {
        const csDiv = document.createElement('div');
        csDiv.style.padding = '4px 0';
        csDiv.innerHTML = `<strong>📞 客服顧問</strong>: ${staffInfo.customerService.name}${staffInfo.customerService.phone ? ` (分機: ${staffInfo.customerService.phone})` : ''}`;
        crmCSInfo.appendChild(csDiv);
        hasAnyInfo = true;
      }
      
      if (hasAnyInfo) {
        crmCSSection.style.display = 'block';
      } else {
        crmCSSection.style.display = 'none';
      }
    } else {
      crmCSSection.style.display = 'none';
    }

    // 顯示客製程式清單
    if (customRecords && customRecords.length > 0) {
      const programs = formatter.extractCustomPrograms(customRecords);
      if (programs.length > 0) {
        crmProgramsList.innerHTML = '';
        programs.forEach((program, index) => {
          const item = document.createElement('div');
          item.style.padding = '12px 0';
          item.style.borderBottom = index < programs.length - 1 ? '1px solid #DFE1E6' : 'none';
          let html = `<div style="font-weight: 600; margin-bottom: 4px;">${index + 1}. ${program.functionName || '未命名功能'}</div>`;
          
          // 顯示客製分類資訊
          if (program.customizeClass) {
            html += `<div style="color: #6B778C; font-size: 12px;">客製大類: ${program.customizeClass}</div>`;
          }
          if (program.customizeSubClass) {
            html += `<div style="color: #6B778C; font-size: 12px;">客製小類: ${program.customizeSubClass}</div>`;
          }
          
          if (program.fileName) {
            html += `<div style="color: #6B778C; font-size: 12px;">檔案: <code>${program.fileName}</code></div>`;
          }
          if (program.description) {
            html += `<div style="color: #6B778C; margin-top: 4px;">${program.description}</div>`;
          }
          if (program.engineer) {
            html += `<div style="color: #172B4D; font-size: 12px; font-weight: 500; margin-top: 4px;">👤 施作人員: ${program.engineer}</div>`;
          }
          if (program.version) {
            html += `<div style="color: #6B778C; font-size: 12px;">客製方式: ${program.version}</div>`;
          }
          if (program.updateDate) {
            html += `<div style="color: #6B778C; font-size: 12px;">施作日期: ${program.updateDate}</div>`;
          }
          if (program.remark) {
            html += `<div style="color: #6B778C; font-size: 12px; font-style: italic; margin-top: 4px;">備註: ${program.remark}</div>`;
          }
          item.innerHTML = html;
          crmProgramsList.appendChild(item);
        });
        crmProgramsSection.style.display = 'block';
      } else {
        crmProgramsSection.style.display = 'none';
      }
    } else {
      crmProgramsSection.style.display = 'none';
    }
  }

  // === CRM API 測試功能 ===

  // 測試 CRM API 連線（透過代理伺服器）
  async function testCRMAPI() {
    if (!crmTestApiBtn || !crmApiStatus) return;

    crmTestApiBtn.disabled = true;
    crmTestApiBtn.textContent = '測試中...';
    crmApiStatus.textContent = '正在測試...';
    crmApiStatus.style.color = '#6B778C';

    try {
      // 檢查是否設定代理伺服器 URL
      const result = await chrome.storage.sync.get(['proxyServerUrl']);
      const proxyServerUrl = result.proxyServerUrl;
      
      if (!proxyServerUrl) {
        crmApiStatus.textContent = '❌ 請先設定代理伺服器 URL';
        crmApiStatus.style.color = '#DE350B';
        return;
      }

      console.log('[CRM API 測試] 使用代理伺服器:', proxyServerUrl);
      
      // 測試三個端點（透過代理伺服器）
      const endpoints = [
        { 
          name: '聯絡人', 
          endpoint: '/promgr/api/ha-crm/contact/get-specific-ha-contacts',
          body: { invoice: '51712072', haProductNo: 1, options: [1] }
        },
        { 
          name: '版更客戶', 
          endpoint: '/promgr/api/ha-crm/customer-update/get-customer-updates',
          body: { invoice: '51712072' }
        },
        { 
          name: '客製紀錄', 
          endpoint: '/promgr/api/ha-crm/customize-record/get-customize-records',
          body: { invoice: '51712072' }
        }
      ];

      const results = [];
      for (const ep of endpoints) {
        try {
          console.log(`[CRM API 測試] 測試端點: ${ep.name}`, ep.endpoint);
          console.log(`[CRM API 測試] ${ep.name} 請求 Body:`, JSON.stringify(ep.body, null, 2));
          
          // 透過 background script 呼叫 API（可以存取 cookie）
          const response = await chrome.runtime.sendMessage({
            action: 'testCRMAPI',
            data: {
              endpoint: ep.endpoint,
              body: ep.body
            }
          });

          if (response && response.success) {
            const responseData = response.data;
            const isJson = true; // background script 已經解析為 JSON
            
            // 檢查是否有資料
            const hasData = responseData && (
              (Array.isArray(responseData) && responseData.length > 0) ||
              (typeof responseData === 'object' && Object.keys(responseData).length > 0)
            );
            
            results.push({
              name: ep.name,
              status: response.status || 200,
              ok: true,
              statusText: response.statusText || 'OK',
              isJson: isJson,
              hasData: hasData
            });
            
            console.log(`[CRM API 測試] ${ep.name} 回應: ${response.status || 200} ${response.statusText || 'OK'} (JSON)`);
            if (hasData) {
              console.log(`[CRM API 測試] ${ep.name} 資料筆數:`, Array.isArray(responseData) ? responseData.length : '物件');
            }
          } else {
            const errorMsg = response?.error || '未知錯誤';
            const status = response?.status || 400;
            const statusText = response?.statusText || 'Bad Request';
            
            results.push({
              name: ep.name,
              status: status,
              ok: false,
              statusText: statusText,
              isJson: false,
              error: errorMsg
            });
            
            console.error(`[CRM API 測試] ${ep.name} 錯誤:`, errorMsg);
            console.error(`[CRM API 測試] ${ep.name} 狀態:`, status, statusText);
          }
        } catch (error) {
          console.error(`[CRM API 測試] ${ep.name} 錯誤:`, error);
          results.push({
            name: ep.name,
            error: error.message || String(error)
          });
        }
      }

      // 分析結果
      const successCount = results.filter(r => r.ok && r.isJson && r.hasData).length;
      const partialSuccessCount = results.filter(r => r.ok && r.isJson && !r.hasData).length;
      const errorCount = results.filter(r => r.error || (r.status && r.status >= 400 && r.status < 500 && !r.isJson)).length;

      if (successCount > 0) {
        // 至少有一個端點成功返回 JSON 資料
        crmApiStatus.textContent = `✅ 連線正常 (${successCount}/3 端點成功，${partialSuccessCount} 個無資料)`;
        crmApiStatus.style.color = '#36B37E';
        
        // 顯示詳細資訊
        const details = results.map(r => {
          if (r.error) return `${r.name}: 錯誤 - ${r.error}`;
          if (r.ok && r.isJson && r.hasData) return `${r.name}: ✅ 成功 (${r.status})`;
          if (r.ok && r.isJson && !r.hasData) return `${r.name}: ⚠️ 成功但無資料 (${r.status})`;
          if (r.ok && !r.isJson) return `${r.name}: ⚠️ 非 JSON 回應 (${r.status})`;
          if (r.status < 500) return `${r.name}: 可達 (${r.status})`;
          return `${r.name}: 錯誤 (${r.status})`;
        }).join('; ');
        
        console.log('[CRM API 測試] 詳細結果:', details);
      } else if (partialSuccessCount > 0) {
        // 有端點可以連線但無資料
        crmApiStatus.textContent = `⚠️ 連線正常但無資料 (${partialSuccessCount}/3 端點可達)`;
        crmApiStatus.style.color = '#FFAB00';
      } else if (errorCount > 0) {
        // 所有端點都有問題
        const errorMsg = results.find(r => r.error)?.error || '連線失敗';
        crmApiStatus.textContent = `❌ 連線失敗: ${errorMsg.substring(0, 30)}...`;
        crmApiStatus.style.color = '#DE350B';
      } else {
        crmApiStatus.textContent = '⚠️ 無法確定狀態';
        crmApiStatus.style.color = '#FFAB00';
      }

    } catch (error) {
      console.error('[CRM API 測試] 測試失敗:', error);
      crmApiStatus.textContent = `❌ 測試失敗: ${error.message.substring(0, 40)}...`;
      crmApiStatus.style.color = '#DE350B';
    } finally {
      crmTestApiBtn.disabled = false;
      crmTestApiBtn.textContent = '🔍 測試 API';
    }
  }

  // CRM 查詢事件監聽
  if (crmSearchBtn) {
    crmSearchBtn.addEventListener('click', () => {
      const searchValue = crmSearchInput ? crmSearchInput.value.trim() : '';
      if (searchValue) {
        performCRMQuery(searchValue);
      }
    });
  }

  if (crmSearchInput) {
    crmSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const searchValue = e.target.value.trim();
        if (searchValue) {
          performCRMQuery(searchValue);
        }
      }
    });
  }

  // CRM API 測試按鈕事件監聽
  if (crmTestApiBtn) {
    crmTestApiBtn.addEventListener('click', testCRMAPI);
  }

  // === 複製功能 ===

  // 複製到剪貼簿
  async function copyToClipboard(text, buttonElement = null) {
    try {
      // 使用 Clipboard API
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        
        // 顯示複製成功提示
        if (buttonElement) {
          const originalText = buttonElement.textContent;
          buttonElement.textContent = '✓';
          buttonElement.style.color = '#36B37E';
          setTimeout(() => {
            buttonElement.textContent = originalText;
            buttonElement.style.color = '#6B778C';
          }, 1000);
        }
        
        return true;
      } else {
        // 降級方案：使用傳統方法
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
        
        if (buttonElement) {
          const originalText = buttonElement.textContent;
          buttonElement.textContent = '✓';
          buttonElement.style.color = '#36B37E';
          setTimeout(() => {
            buttonElement.textContent = originalText;
            buttonElement.style.color = '#6B778C';
          }, 1000);
        }
        
        return true;
      }
    } catch (error) {
      console.error('複製失敗:', error);
      if (buttonElement) {
        buttonElement.textContent = '✗';
        buttonElement.style.color = '#DE350B';
        setTimeout(() => {
          buttonElement.textContent = '📋';
          buttonElement.style.color = '#6B778C';
        }, 1000);
      }
      return false;
    }
  }

  // 為複製按鈕綁定事件
  if (apiCopyButtons && apiCopyButtons.length > 0) {
    apiCopyButtons.forEach(button => {
      button.addEventListener('click', async (e) => {
        const endpointId = button.getAttribute('data-endpoint');
        const inputElement = document.getElementById(endpointId);
        
        if (inputElement) {
          const fullUrl = `https://promgr.pro.104dc.com/promgr${inputElement.value}`;
          await copyToClipboard(fullUrl, button);
        }
      });
    });
  }

  // 初始化
  loadSettings();
})();
