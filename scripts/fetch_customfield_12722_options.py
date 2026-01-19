#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
JIRA 欄位 customfield_12722 選項值抓取腳本

此腳本用於：
1. 連接到 JIRA API
2. 取得 customfield_12722 欄位的所有選項值（下拉選單選項）
3. 將結果存成 JSON 檔案
"""

import os
import sys
import json
import argparse
from datetime import datetime, timedelta
from typing import List, Dict, Optional

try:
    import requests
    from dotenv import load_dotenv
except ImportError as e:
    print(f"錯誤：缺少必要的套件。請執行：pip install -r requirements.txt")
    print(f"詳細錯誤：{e}")
    sys.exit(1)

# 載入環境變數
load_dotenv()


class JiraFieldFetcher:
    """JIRA 欄位選項值抓取器"""
    
    def __init__(self, domain: str, email: str, api_token: str):
        """
        初始化 JIRA 連接
        
        Args:
            domain: JIRA Domain（例如：104corp.atlassian.net）
            email: JIRA Email
            api_token: JIRA API Token
        """
        self.domain = domain.rstrip('/')
        self.email = email
        self.api_token = api_token
        self.base_url = f"https://{self.domain}/rest/api/3"
        self.session = requests.Session()
        self.session.auth = (email, api_token)
        self.session.headers.update({
            'Accept': 'application/json',
            'Content-Type': 'application/json'
        })
    
    def test_connection(self) -> bool:
        """測試 JIRA 連接"""
        try:
            response = self.session.get(f"{self.base_url}/myself")
            if response.status_code == 200:
                user_info = response.json()
                print(f"[OK] 連接成功！使用者：{user_info.get('displayName', 'Unknown')} ({user_info.get('emailAddress', 'Unknown')})")
                return True
            else:
                print(f"[ERROR] 連接失敗：{response.status_code} {response.text}")
                return False
        except Exception as e:
            print(f"[ERROR] 連接錯誤：{e}")
            return False
    
    def get_field_info(self, field_id: str) -> Optional[Dict]:
        """
        取得欄位資訊
        
        Args:
            field_id: 欄位 ID（例如：customfield_12722）
        
        Returns:
            欄位資訊字典，如果找不到則返回 None
        """
        try:
            print(f"正在取得欄位資訊...")
            response = self.session.get(f"{self.base_url}/field")
            response.raise_for_status()
            fields = response.json()
            
            for field in fields:
                if field.get('id') == field_id:
                    print(f"[OK] 找到欄位：{field.get('name')} ({field.get('id')})")
                    return field
            
            print(f"[ERROR] 找不到欄位：{field_id}")
            return None
            
        except requests.exceptions.RequestException as e:
            print(f"[ERROR] 取得欄位資訊失敗：{e}")
            return None
    
    def get_field_options(self, field_id: str) -> List[Dict]:
        """
        取得欄位的選項值
        
        Args:
            field_id: 欄位 ID
        
        Returns:
            選項值列表
        """
        options = []
        seen_values = set()
        
        # 方法 1: 從 Issue Create Meta 取得
        try:
            print(f"正在嘗試取得欄位選項（方法 1：Create Meta）...")
            # 取得所有專案
            projects_response = self.session.get(f"{self.base_url}/project")
            if projects_response.status_code == 200:
                projects = projects_response.json()
                if projects:
                    # 嘗試前幾個專案
                    for project in projects[:5]:
                        try:
                            project_key = project.get('key')
                            print(f"  嘗試專案：{project_key}")
                            
                            # 取得 Create Meta
                            meta_response = self.session.get(
                                f"{self.base_url}/issue/createmeta",
                                params={
                                    'projectKeys': project_key,
                                    'expand': 'projects.issuetypes.fields'
                                }
                            )
                            
                            if meta_response.status_code == 200:
                                meta = meta_response.json()
                                # 解析欄位選項
                                for proj in meta.get('projects', []):
                                    for issue_type in proj.get('issuetypes', []):
                                        fields = issue_type.get('fields', {})
                                        if field_id in fields:
                                            field_info = fields[field_id]
                                            # 檢查是否有 allowedValues（選項值）
                                            if 'allowedValues' in field_info:
                                                for option in field_info['allowedValues']:
                                                    value = option.get('value', '') or option.get('name', '') or str(option)
                                                    if value and value not in seen_values:
                                                        seen_values.add(value)
                                                        options.append({
                                                            'value': value,
                                                            'id': option.get('id'),
                                                            'self': option.get('self')
                                                        })
                                                if options:
                                                    print(f"  [OK] 從 Create Meta 取得 {len(options)} 個選項")
                                                    return options
                        except Exception as e:
                            print(f"  專案 {project.get('key')} 處理失敗：{e}")
                            continue
        except Exception as e:
            print(f"  [WARN] 方法 1 失敗：{e}")
        
        # 方法 2: 從現有 Issue 收集欄位值（備用方案）
        try:
            print(f"正在嘗試取得欄位選項（方法 2：從現有 Issue 收集）...")
            # 查詢最近 1000 個 Issue，收集該欄位的所有值
            # 使用新的 search/jql API，需要加入限制條件（例如：最近 1 年更新的 Issue）
            one_year_ago = (datetime.now() - timedelta(days=365)).strftime('%Y-%m-%d')
            jql_query = f'updated >= "{one_year_ago}" ORDER BY updated DESC'
            
            search_response = self.session.post(
                f"{self.base_url}/search/jql",
                json={
                    'jql': jql_query,
                    'fields': [field_id],
                    'maxResults': 1000
                }
            )
            
            if search_response.status_code == 200:
                search_result = search_response.json()
                issues = search_result.get('issues', [])
                print(f"  查詢到 {len(issues)} 個 Issue")
                
                for issue in issues:
                    field_value = issue.get('fields', {}).get(field_id)
                    if field_value:
                        # 處理不同類型的欄位值
                        if isinstance(field_value, dict):
                            value = field_value.get('value') or field_value.get('name') or str(field_value)
                            if value and value not in seen_values:
                                seen_values.add(value)
                                options.append({
                                    'value': value,
                                    'id': field_value.get('id'),
                                    'self': field_value.get('self')
                                })
                        elif isinstance(field_value, list):
                            for item in field_value:
                                if isinstance(item, dict):
                                    value = item.get('value') or item.get('name') or str(item)
                                else:
                                    value = str(item)
                                if value and value not in seen_values:
                                    seen_values.add(value)
                                    options.append({
                                        'value': value,
                                        'id': item.get('id') if isinstance(item, dict) else None,
                                        'self': item.get('self') if isinstance(item, dict) else None
                                    })
                        else:
                            value = str(field_value)
                            if value and value not in seen_values:
                                seen_values.add(value)
                                options.append({'value': value})
                
                print(f"  [OK] 從現有 Issue 收集到 {len(options)} 個唯一值")
                return options
            else:
                print(f"  [ERROR] 查詢 Issue 失敗：{search_response.status_code} {search_response.text[:200]}")
        except Exception as e:
            print(f"  [WARN] 方法 2 失敗：{e}")
            import traceback
            traceback.print_exc()
        
        return options


def main():
    """主函數"""
    parser = argparse.ArgumentParser(
        description='抓取 JIRA 欄位 customfield_12722 的所有選項值',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
範例：
  # 使用環境變數
  py scripts/fetch_customfield_12722_options.py
  
  # 指定參數
  py scripts/fetch_customfield_12722_options.py --domain 104corp.atlassian.net --email your@email.com --api-token YOUR_TOKEN
  
  # 指定輸出檔案
  py scripts/fetch_customfield_12722_options.py --output data/customfield_12722_options.json
        """
    )
    
    parser.add_argument(
        '--domain',
        type=str,
        default=os.getenv('JIRA_DOMAIN') or os.getenv('jira_domain'),
        help='JIRA Domain（例如：104corp.atlassian.net）'
    )
    parser.add_argument(
        '--email',
        type=str,
        default=os.getenv('JIRA_EMAIL') or os.getenv('jira_email'),
        help='JIRA Email'
    )
    parser.add_argument(
        '--api-token',
        type=str,
        default=os.getenv('JIRA_API_TOKEN') or os.getenv('jira_api_token') or os.getenv('jira_api_key'),
        help='JIRA API Token'
    )
    parser.add_argument(
        '--output',
        type=str,
        default='data/customfield_12722_options.json',
        help='輸出 JSON 檔案路徑（預設：data/customfield_12722_options.json）'
    )
    
    args = parser.parse_args()
    
    # 驗證必要參數
    if not args.domain:
        print("錯誤：請提供 JIRA Domain（使用 --domain 參數或設定 JIRA_DOMAIN 環境變數）")
        sys.exit(1)
    
    if not args.email:
        print("錯誤：請提供 JIRA Email（使用 --email 參數或設定 JIRA_EMAIL 環境變數）")
        sys.exit(1)
    
    if not args.api_token:
        print("錯誤：請提供 JIRA API Token（使用 --api-token 參數或設定 JIRA_API_TOKEN 環境變數）")
        sys.exit(1)
    
    # 建立輸出目錄
    output_dir = os.path.dirname(args.output)
    if output_dir and not os.path.exists(output_dir):
        os.makedirs(output_dir)
        print(f"[OK] 建立輸出目錄：{output_dir}")
    
    # 初始化抓取器
    print("=" * 60)
    print("JIRA 欄位 customfield_12722 選項值抓取腳本")
    print("=" * 60)
    print()
    
    fetcher = JiraFieldFetcher(args.domain, args.email, args.api_token)
    
    # 測試連接
    if not fetcher.test_connection():
        print("\n[ERROR] 無法連接到 JIRA，請檢查設定")
        sys.exit(1)
    
    print()
    
    # 取得欄位資訊
    field_id = 'customfield_12722'
    field = fetcher.get_field_info(field_id)
    
    if not field:
        print(f"\n[ERROR] 找不到欄位：{field_id}")
        sys.exit(1)
    
    field_name = field.get('name', 'Unknown')
    print()
    
    # 取得選項值
    print(f"正在取得欄位選項值...")
    options = fetcher.get_field_options(field_id)
    
    if not options:
        print("[ERROR] 無法取得欄位選項值")
        sys.exit(1)
    
    print(f"[OK] 取得 {len(options)} 個選項值")
    print()
    
    # 建立輸出資料
    output_data = {
        'fieldId': field_id,
        'fieldName': field_name,
        'lastUpdated': datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
        'totalOptions': len(options),
        'options': options
    }
    
    # 儲存 JSON 檔案
    try:
        with open(args.output, 'w', encoding='utf-8') as f:
            json.dump(output_data, f, ensure_ascii=False, indent=2)
        print(f"[OK] 結果已儲存至：{args.output}")
        print(f"  欄位名稱：{field_name}")
        print(f"  欄位 ID：{field_id}")
        print(f"  選項總數：{len(options)}")
    except Exception as e:
        print(f"[ERROR] 儲存檔案失敗：{e}")
        sys.exit(1)
    
    print()
    print("=" * 60)
    print("完成！")
    print("=" * 60)


if __name__ == '__main__':
    main()
