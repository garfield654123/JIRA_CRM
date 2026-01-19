// Jira API 封裝
class JiraAPI {
  constructor(domain, apiToken) {
    this.domain = domain;
    this.apiToken = apiToken;
    this.email = null; // 可選的 email，用於認證
    this.baseUrl = `https://${domain}/rest/api/3`;
  }

  // 建立認證標頭
  getAuthHeaders() {
    // Jira API Token 使用 Basic Auth，格式為 email:token
    // 優先使用實例的 email，否則使用 token:token（向後相容）
    const email = this.email;
    const authString = email ? `${email}:${this.apiToken}` : `${this.apiToken}:${this.apiToken}`;
    const auth = btoa(authString);
    return {
      'Authorization': `Basic ${auth}`,
      'Accept': 'application/json',
      'Content-Type': 'application/json'
    };
  }

  // 取得 Issue 詳細資訊
  async getIssue(issueKey) {
    try {
      const url = `${this.baseUrl}/issue/${issueKey}?fields=summary,description,customfield_*`;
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

  // 取得 Issue 的所有欄位（包含自訂欄位）
  async getIssueFields(issueKey) {
    try {
      const issue = await this.getIssue(issueKey);
      return issue.fields || {};
    } catch (error) {
      console.error('取得 Issue 欄位失敗:', error);
      throw error;
    }
  }

  // 取得特定自訂欄位值
  async getCustomFieldValue(issueKey, fieldId) {
    try {
      const fields = await this.getIssueFields(issueKey);
      return fields[fieldId] || null;
    } catch (error) {
      console.error('取得自訂欄位失敗:', error);
      throw error;
    }
  }

  // 張貼評論到 Issue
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

      const data = await response.json();
      return data;
    } catch (error) {
      console.error('張貼評論錯誤:', error);
      throw error;
    }
  }

  // 張貼 Markdown 格式評論（轉換為 Jira 格式）
  async addMarkdownComment(issueKey, markdownText) {
    // 將 Markdown 轉換為 Jira 格式
    // 簡化版本：直接使用文字，Jira 會自動處理部分格式
    // 或者可以使用更完整的轉換函式
    const jiraText = this.markdownToJira(markdownText);
    return await this.addComment(issueKey, jiraText);
  }

  // 簡單的 Markdown 轉 Jira 格式
  markdownToJira(markdown) {
    let jira = markdown;

    // 標題轉換
    jira = jira.replace(/^### (.*$)/gim, 'h3. $1');
    jira = jira.replace(/^## (.*$)/gim, 'h2. $1');
    jira = jira.replace(/^# (.*$)/gim, 'h1. $1');

    // 粗體
    jira = jira.replace(/\*\*(.*?)\*\*/g, '*$1*');

    // 斜體
    jira = jira.replace(/\*(.*?)\*/g, '_$1_');

    // 程式碼區塊
    jira = jira.replace(/```([\s\S]*?)```/g, '{code}$1{code}');
    jira = jira.replace(/`([^`]+)`/g, '{{$1}}');

    // 列表
    jira = jira.replace(/^\* (.*$)/gim, '* $1');
    jira = jira.replace(/^- (.*$)/gim, '- $1');

    // 連結
    jira = jira.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '[$1|$2]');

    return jira;
  }
}

// 匯出（用於 Service Worker）
if (typeof module !== 'undefined' && module.exports) {
  module.exports = JiraAPI;
}
