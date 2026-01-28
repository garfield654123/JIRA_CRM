// Popup 邏輯
(function() {
  'use strict';

  const statusDiv = document.getElementById('status');
  const openOptionsBtn = document.getElementById('openOptions');
  const openJiraLink = document.getElementById('openJira');
  const enableQueryButtonToggle = document.getElementById('enableQueryButton');

  // 顯示狀態
  function showStatus(message, type = 'info') {
    statusDiv.textContent = message;
    statusDiv.className = `status ${type}`;
    statusDiv.style.display = 'block';
  }

  // 讀取按鈕顯示設定
  async function loadButtonSetting() {
    try {
      const result = await chrome.storage.sync.get(['enableQueryButton']);
      // 預設值為 true（開啟）
      const enabled = result.enableQueryButton !== undefined ? result.enableQueryButton : true;
      enableQueryButtonToggle.checked = enabled;
    } catch (error) {
      console.error('讀取按鈕設定失敗:', error);
      // 預設為開啟
      enableQueryButtonToggle.checked = true;
    }
  }

  // 儲存按鈕顯示設定
  async function saveButtonSetting(enabled) {
    try {
      await chrome.storage.sync.set({ enableQueryButton: enabled });
      console.log('按鈕顯示設定已儲存:', enabled);
    } catch (error) {
      console.error('儲存按鈕設定失敗:', error);
    }
  }

  // 檢查設定
  async function checkSettings() {
    try {
      const settings = await chrome.storage.sync.get(['jiraDomain', 'jiraApiToken']);
      
      if (!settings.jiraDomain || !settings.jiraApiToken) {
        showStatus('請先完成擴充設定', 'error');
      } else {
        showStatus('擴充已就緒', 'success');
      }
    } catch (error) {
      console.error('檢查設定失敗:', error);
      showStatus('檢查設定時發生錯誤', 'error');
    }
  }

  // 開啟設定頁面
  openOptionsBtn.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  // 開啟 Jira
  openJiraLink.addEventListener('click', async (e) => {
    e.preventDefault();
    try {
      const settings = await chrome.storage.sync.get(['jiraDomain']);
      if (settings.jiraDomain) {
        chrome.tabs.create({ url: `https://${settings.jiraDomain}` });
      } else {
        showStatus('請先設定 Jira Domain', 'error');
      }
    } catch (error) {
      console.error('開啟 Jira 失敗:', error);
    }
  });

  // 監聽開關變化事件
  enableQueryButtonToggle.addEventListener('change', async (e) => {
    const enabled = e.target.checked;
    await saveButtonSetting(enabled);
    
    // 通知所有標籤頁設定已改變（可選，讓按鈕立即更新）
    try {
      const tabs = await chrome.tabs.query({});
      tabs.forEach(tab => {
        chrome.tabs.sendMessage(tab.id, { action: 'buttonSettingChanged', enabled: enabled }).catch(() => {
          // 忽略錯誤（可能該標籤頁沒有 content script）
        });
      });
    } catch (error) {
      console.error('通知標籤頁失敗:', error);
    }
  });

  // 初始化
  loadButtonSetting();
  checkSettings();
})();
