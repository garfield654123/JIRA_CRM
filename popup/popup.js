// Popup 邏輯
(function() {
  'use strict';

  const statusDiv = document.getElementById('status');
  const openOptionsBtn = document.getElementById('openOptions');
  const openJiraLink = document.getElementById('openJira');

  // 顯示狀態
  function showStatus(message, type = 'info') {
    statusDiv.textContent = message;
    statusDiv.className = `status ${type}`;
    statusDiv.style.display = 'block';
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

  // 初始化
  checkSettings();
})();
