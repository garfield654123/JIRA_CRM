/**
 * JIRA 客戶名稱欄位選項值抓取模組
 * 
 * 功能：
 * 1. 連接到 JIRA API
 * 2. 探索並找到「客戶名稱」自訂欄位
 * 3. 取得該欄位的所有選項值（下拉選單選項）
 * 4. 分析欄位值格式，嘗試找出統編
 * 5. 將結果存到 Chrome Storage
 */

class CustomerFieldFetcher {
    /**
     * 初始化 JIRA 連接
     * @param {string} serverUrl - JIRA Server URL（例如：http://172.19.5.113:10100 或 https://104corp.atlassian.net）
     * @param {string} email - JIRA Email
     * @param {string} apiToken - JIRA API Token
     */
    constructor(serverUrl, email, apiToken) {
        // 支援完整 URL 或舊版的 domain 格式
        if (serverUrl.startsWith('http://') || serverUrl.startsWith('https://')) {
            this.serverUrl = serverUrl.replace(/\/$/, ''); // 移除結尾斜線
        } else {
            // 向後兼容：舊版 domain 格式
            this.serverUrl = `https://${serverUrl.replace(/\/$/, '')}`;
        }
        
        this.email = email;
        this.apiToken = apiToken;
        
        // 判斷是 Jira Cloud 還是 Jira Server，自動選擇 API 版本
        const isCloud = this.serverUrl.includes('atlassian.net');
        this.apiVersion = isCloud ? '3' : '2';
        this.baseUrl = `${this.serverUrl}/rest/api/${this.apiVersion}`;
        
        console.log(`[CustomerFieldFetcher] 初始化: ${this.serverUrl}, API 版本: ${this.apiVersion}`);
    }

    /**
     * 發送 JIRA API 請求
     * @param {string} endpoint - API 端點
     * @param {object} options - fetch 選項
     * @returns {Promise<object>} - API 回應
     */
    async apiRequest(endpoint, options = {}) {
        const url = `${this.baseUrl}${endpoint}`;
        const headers = {
            'Authorization': `Basic ${btoa(`${this.email}:${this.apiToken}`)}`,
            'Accept': 'application/json',
            'Content-Type': 'application/json',
            ...options.headers
        };

        const response = await fetch(url, { ...options, headers });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`API Error: ${response.status} ${response.statusText} - ${errorText}`);
        }

        return response.json();
    }

    /**
     * 測試 JIRA 連接
     * @returns {Promise<object>} - 使用者資訊
     */
    async testConnection() {
        return this.apiRequest('/myself');
    }

    /**
     * 取得所有欄位
     * @returns {Promise<Array>} - 欄位列表
     */
    async getAllFields() {
        return this.apiRequest('/field');
    }

    /**
     * 尋找自訂欄位
     * @param {string} fieldName - 欄位名稱（例如：「客戶名稱」）
     * @param {string} fieldId - 欄位 ID（例如：customfield_10001）
     * @returns {Promise<object|null>} - 欄位資訊
     */
    async findCustomField(fieldName = null, fieldId = null) {
        const fields = await this.getAllFields();

        // 如果提供了欄位 ID，直接查找
        if (fieldId) {
            const field = fields.find(f => f.id === fieldId);
            if (field) return field;
        }

        // 如果提供了欄位名稱，查找匹配的欄位
        if (fieldName) {
            // 嘗試精確匹配
            let field = fields.find(f => f.name === fieldName);
            if (field) return field;

            // 嘗試部分匹配（包含關鍵字）
            field = fields.find(f => f.name && f.name.toLowerCase().includes(fieldName.toLowerCase()));
            if (field) return field;
        }

        // 如果都沒有提供，嘗試自動尋找「客戶」相關欄位
        const customerFields = fields.filter(f =>
            f.id && f.id.startsWith('customfield_') &&
            f.name && (
                f.name.includes('客戶') ||
                f.name.includes('公司') ||
                f.name.toLowerCase().includes('customer') ||
                f.name.toLowerCase().includes('company')
            )
        );

        if (customerFields.length > 0) {
            return customerFields[0];
        }

        return null;
    }

    /**
     * 列出所有自訂欄位（供使用者選擇）
     * @returns {Promise<Array>} - 自訂欄位列表
     */
    async listCustomFields() {
        const fields = await this.getAllFields();
        return fields
            .filter(f => f.id && f.id.startsWith('customfield_'))
            .map(f => ({
                id: f.id,
                name: f.name,
                type: f.schema?.type || 'unknown'
            }));
    }

    /**
     * 取得欄位的選項值
     * @param {string} fieldId - 欄位 ID
     * @param {string} issueKey - Issue Key（例如：PROJ-123），如果提供則從該 Issue 的 Edit Meta 取得選項
     * @param {function} progressCallback - 進度回調函數
     * @returns {Promise<Array>} - 選項值列表
     */
    async getFieldOptions(fieldId, issueKey = null, progressCallback = null) {
        const options = [];
        const seenIds = new Set();

        // 方法 1: 如果提供了 Issue Key，優先從該 Issue 的 Edit Meta 取得（最可靠的方法）
        if (issueKey) {
            try {
                if (progressCallback) progressCallback(`正在從 Issue ${issueKey} 的 Edit Meta 取得選項...`);

                // 驗證 Issue 是否存在
                const issue = await this.apiRequest(`/issue/${issueKey}`);
                const issueSummary = issue.fields?.summary || 'N/A';
                if (progressCallback) progressCallback(`✅ Issue 存在: ${issueKey} - ${issueSummary}`);

                // 取得 Edit Meta
                const editmeta = await this.apiRequest(`/issue/${issueKey}/editmeta`);
                const fieldsMeta = editmeta.fields || {};

                if (!fieldsMeta[fieldId]) {
                    throw new Error(`欄位 ${fieldId} 不存在於 Issue ${issueKey} 的 Edit Meta 中`);
                }

                const fieldMeta = fieldsMeta[fieldId];
                const allowedValues = fieldMeta.allowedValues || [];

                if (allowedValues.length === 0) {
                    throw new Error(`欄位 ${fieldId} 在 Issue ${issueKey} 中沒有可選項`);
                }

                for (const option of allowedValues) {
                    const optionId = option.id;
                    const optionValue = option.value || option.name || '';

                    if (optionId && !seenIds.has(optionId)) {
                        seenIds.add(optionId);
                        options.push({
                            value: optionValue,
                            id: String(optionId),
                            self: option.self
                        });
                    }
                }

                if (progressCallback) progressCallback(`✅ 從 Edit Meta 取得 ${options.length} 個選項`);
                return options;
            } catch (e) {
                console.error('從 Issue Edit Meta 取得選項失敗:', e);
                if (progressCallback) progressCallback(`⚠️ Edit Meta 方法失敗: ${e.message}`);
                // 繼續嘗試其他方法
            }
        }

        // 方法 2: 嘗試從 Create Meta 取得（適用於 Select List）
        try {
            if (progressCallback) progressCallback('正在嘗試從 Create Meta 取得選項...');

            const projects = await this.apiRequest('/project');

            if (projects && projects.length > 0) {
                // 遍歷前幾個專案嘗試取得選項
                for (const project of projects.slice(0, 5)) {
                    try {
                        const meta = await this.apiRequest(
                            `/issue/createmeta?projectKeys=${project.key}&expand=projects.issuetypes.fields`
                        );

                        for (const proj of meta.projects || []) {
                            for (const issueType of proj.issuetypes || []) {
                                const fields = issueType.fields || {};
                                if (fields[fieldId] && fields[fieldId].allowedValues) {
                                    for (const option of fields[fieldId].allowedValues) {
                                        const optionId = option.id;
                                        const value = option.value || option.name || '';
                                        if (value && optionId && !seenIds.has(optionId)) {
                                            seenIds.add(optionId);
                                            options.push({
                                                value: value,
                                                id: String(optionId),
                                                self: option.self
                                            });
                                        }
                                    }
                                    if (options.length > 0) {
                                        if (progressCallback) progressCallback(`從 Create Meta 取得 ${options.length} 個選項`);
                                        return options;
                                    }
                                }
                            }
                        }
                    } catch (e) {
                        // 該專案可能沒有此欄位，繼續嘗試
                    }
                }
            }
        } catch (e) {
            console.warn('Create Meta 方法失敗:', e);
        }

        // 方法 3: 從現有 Issue 收集欄位值（備用方案）
        try {
            if (progressCallback) progressCallback('正在從現有 Issue 收集選項值...');

            const searchResult = await this.apiRequest(
                `/search?jql=ORDER BY updated DESC&fields=${fieldId}&maxResults=1000`
            );

            const issues = searchResult.issues || [];
            const seenValues = new Set();

            for (const issue of issues) {
                const fieldValue = issue.fields?.[fieldId];
                if (fieldValue) {
                    this._extractFieldValue(fieldValue, seenValues, options);
                }
            }

            if (progressCallback) progressCallback(`從現有 Issue 收集到 ${options.length} 個唯一值`);
        } catch (e) {
            console.error('從 Issue 收集失敗:', e);
        }

        return options;
    }

    /**
     * 從欄位值中提取實際值
     * @private
     */
    _extractFieldValue(fieldValue, seenValues, options) {
        if (typeof fieldValue === 'object' && fieldValue !== null) {
            if (Array.isArray(fieldValue)) {
                for (const item of fieldValue) {
                    this._extractFieldValue(item, seenValues, options);
                }
            } else {
                const value = fieldValue.value || fieldValue.name || '';
                if (value && !seenValues.has(value)) {
                    seenValues.add(value);
                    options.push({ value });
                }
            }
        } else if (typeof fieldValue === 'string' && fieldValue) {
            if (!seenValues.has(fieldValue)) {
                seenValues.add(fieldValue);
                options.push({ value: fieldValue });
            }
        }
    }

    /**
     * 從欄位值中提取統編
     * @param {string} value - 欄位值（例如：「80161908 廣穎電通股份有限公司」或「財團法人大學入學考試中心 [12345678]」）
     * @returns {object} - { taxId: string|null, companyName: string }
     */
    extractTaxId(value) {
        if (!value) {
            return { taxId: null, companyName: value };
        }

        // 統編匹配模式（8 位數字）
        // 優先匹配開頭的 8 位數字（格式：統編 公司名稱）
        const patterns = [
            /^(\d{8})\s+(.+)$/,      // 開頭的 8 位數字 + 空格 + 公司名稱（最常見格式）
            /\[(\d{8})\](.+)?/,      // [12345678] 或 [12345678] 公司名稱
            /\((\d{8)\)(.+)?/,       // (12345678) 或 (12345678) 公司名稱
            /統編[：:]\s*(\d{8})/,   // 統編：12345678
            /Tax\s*ID[：:]\s*(\d{8})/i,  // Tax ID: 12345678
            /(\d{8})/                // 8 位連續數字（最後嘗試）
        ];

        for (let i = 0; i < patterns.length; i++) {
            const pattern = patterns[i];
            const match = value.match(pattern);
            if (match) {
                let taxId, companyName;

                if (i === 0) {
                    // 第一個模式：開頭的 8 位數字 + 空格 + 公司名稱
                    taxId = match[1];
                    companyName = match[2].trim();
                } else if (i === 1 || i === 2) {
                    // 第二、三個模式：[12345678] 或 (12345678)
                    taxId = match[1];
                    companyName = (match[2] || '').trim();
                    if (!companyName) {
                        // 如果沒有後面的公司名稱，移除統編部分
                        companyName = value.replace(pattern, '').trim();
                    }
                } else {
                    // 其他模式
                    taxId = match[1];
                    companyName = value.replace(pattern, '').trim();
                }

                // 清理多餘的空白和標點符號
                companyName = companyName.replace(/\s+/g, ' ');
                companyName = companyName.replace(/[\[\]()]/g, '').trim();

                return {
                    taxId,
                    companyName: companyName || value
                };
            }
        }

        // 如果找不到統編，返回原始值作為公司名稱
        return { taxId: null, companyName: value };
    }

    /**
     * 分析選項值，提取統編資訊
     * @param {Array} options - 選項值列表
     * @returns {object} - 分析結果
     */
    analyzeOptions(options) {
        const analyzed = [];
        let withTaxId = 0;
        let withoutTaxId = 0;

        for (const option of options) {
            const value = option.value || '';
            const { taxId, companyName } = this.extractTaxId(value);

            analyzed.push({
                value,
                companyName,
                taxId,
                hasTaxId: taxId !== null
            });

            if (taxId) {
                withTaxId++;
            } else {
                withoutTaxId++;
            }
        }

        return {
            options: analyzed,
            statistics: {
                totalOptions: analyzed.length,
                withTaxId,
                withoutTaxId
            }
        };
    }

    /**
     * 執行完整的抓取流程並儲存結果
     * @param {string} fieldName - 欄位名稱（可選）
     * @param {string} fieldId - 欄位 ID（可選）
     * @param {string} issueKey - Issue Key（可選），如果提供則從該 Issue 的 Edit Meta 取得選項
     * @param {function} progressCallback - 進度回調函數
     * @returns {Promise<object>} - 抓取結果
     */
    async fetchAndSave(fieldName = '客戶名稱', fieldId = null, issueKey = null, progressCallback = null) {
        const log = (msg) => {
            console.log('[CustomerFieldFetcher]', msg);
            if (progressCallback) progressCallback(msg);
        };

        // 步驟 1: 測試連接
        log('測試 JIRA 連接...');
        const user = await this.testConnection();
        log(`連接成功！使用者：${user.displayName}`);

        // 步驟 2: 尋找欄位
        log('正在尋找客戶名稱欄位...');
        const field = await this.findCustomField(fieldName, fieldId);

        if (!field) {
            throw new Error('找不到指定的欄位。請在設定中指定正確的欄位 ID。');
        }

        log(`找到欄位：${field.name} (${field.id})`);

        // 步驟 3: 取得選項值
        log('正在取得欄位選項值...');
        const options = await this.getFieldOptions(field.id, issueKey, log);

        if (options.length === 0) {
            throw new Error('無法取得欄位選項值。請確認欄位類型是否為下拉選單，或檢查 Issue Key 是否正確。');
        }

        log(`取得 ${options.length} 個選項值`);

        // 步驟 4: 分析選項值
        log('正在分析選項值並提取統編...');
        const analyzed = this.analyzeOptions(options);

        // 步驟 5: 建立輸出資料
        const outputData = {
            fieldId: field.id,
            fieldName: field.name,
            issueKey: issueKey || null,
            lastUpdated: new Date().toISOString(),
            ...analyzed
        };

        // 步驟 6: 儲存到 Chrome Storage
        log('正在儲存資料...');
        await chrome.storage.local.set({ customerFieldData: outputData });

        log(`完成！共 ${analyzed.statistics.totalOptions} 個選項，` +
            `${analyzed.statistics.withTaxId} 個有統編，` +
            `${analyzed.statistics.withoutTaxId} 個無統編`);

        return outputData;
    }
}

// 匯出供其他模組使用
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { CustomerFieldFetcher };
}
