#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
CRM API 測試腳本 - 擴充版本

此腳本用於測試三個 CRM API 端點：
1. 聯絡人 API
2. 版更客戶 API
3. 客製紀錄 API

使用方式：
    # 基本使用（預設統編 51712072）
    python test_crm_api_51712072.py
    或
    py test_crm_api_51712072.py
    
    # 指定統編
    py test_crm_api_51712072.py --invoice 51712072
    
    # 批次測試多個統編
    py test_crm_api_51712072.py --invoice 51712072,80161908,81757949
    
    # 指定產品編號和聯絡人類別
    py test_crm_api_51712072.py --invoice 51712072 --product-no 1 --contact-options 1,2,3
    
    # 只測試特定 API
    py test_crm_api_51712072.py --invoice 51712072 --api contact
    py test_crm_api_51712072.py --invoice 51712072 --api customer,custom
    
    # 輸出詳細報告
    py test_crm_api_51712072.py --invoice 51712072 --verbose

依賴套件：
    pip install requests
"""

import requests
import json
import sys
import os
import argparse
from typing import Optional, Dict, Any, List
from datetime import datetime

# 設定 Windows 終端機 UTF-8 編碼
if sys.platform == 'win32':
    os.system('chcp 65001 > nul 2>&1')
    sys.stdout.reconfigure(encoding='utf-8') if hasattr(sys.stdout, 'reconfigure') else None
    sys.stderr.reconfigure(encoding='utf-8') if hasattr(sys.stderr, 'reconfigure') else None


class CRMAPITester:
    """CRM API 測試類別"""
    
    def __init__(self, base_url: str, timeout: int = 10):
        self.base_url = base_url.rstrip('/')
        self.timeout = timeout
        self.session = requests.Session()
        self.session.headers.update({
            'Accept': 'application/json',
            'Content-Type': 'application/json'
        })
    
    def test_endpoint(self, endpoint: str, method: str = 'GET', 
                     params: Optional[Dict] = None, 
                     body: Optional[Dict] = None,
                     verbose: bool = False) -> Dict[str, Any]:
        """
        測試特定 API 端點
        
        Args:
            endpoint: API 端點路徑
            method: HTTP 方法（GET 或 POST）
            params: 查詢參數（用於 GET）
            body: 請求主體（用於 POST）
        
        Returns:
            測試結果字典
        """
        url = f"{self.base_url}{endpoint}"
        if verbose:
            print(f"\n測試端點: {method} {url}")
            if body:
                print(f"請求參數: {json.dumps(body, ensure_ascii=False, indent=2)}")
        
        try:
            if method.upper() == 'POST':
                response = self.session.post(
                    url,
                    json=body,
                    params=params,
                    timeout=self.timeout
                )
            else:
                response = self.session.get(
                    url,
                    params=params,
                    timeout=self.timeout
                )
            
            result = {
                'url': url,
                'method': method,
                'status_code': response.status_code,
                'status_text': response.reason,
                'success': response.ok,
                'content_type': response.headers.get('Content-Type', 'unknown'),
                'content_length': len(response.content)
            }
            
            # 嘗試解析 JSON
            try:
                json_data = response.json()
                # 處理包裝格式：如果回應是 {"code": 200, "data": {...}}，提取內層的 data
                if isinstance(json_data, dict) and 'code' in json_data and 'data' in json_data:
                    inner_data = json_data['data']
                    # 如果內層 data 還是包裝格式（例如聯絡人 API），進一步提取
                    if isinstance(inner_data, dict) and 'data' in inner_data and isinstance(inner_data.get('data'), list):
                        # 聯絡人 API 格式：{"code": 200, "data": {"invoice": "...", "data": [...]}}
                        result['data'] = inner_data['data']  # 提取實際的陣列資料
                        result['wrapped'] = True
                        result['wrapped_level'] = 2
                        result['original_code'] = json_data.get('code')
                        result['metadata'] = {k: v for k, v in inner_data.items() if k != 'data'}
                    else:
                        # 版更客戶 API 格式：{"code": 200, "data": {...}}
                        result['data'] = inner_data
                        result['wrapped'] = True
                        result['wrapped_level'] = 1
                        result['original_code'] = json_data.get('code')
                else:
                    result['data'] = json_data
                    result['wrapped'] = False
                result['is_json'] = True
            except:
                result['data'] = None
                result['is_json'] = False
                result['text_preview'] = response.text[:2000] if response.text else None  # 增加預覽長度
                if not response.ok:
                    result['error_text'] = response.text[:2000]
                # 如果是 HTML 回應，檢查是否為登入頁面或錯誤頁面
                if response.text and '<html' in response.text.lower():
                    result['is_html'] = True
                    # 嘗試提取可能的錯誤訊息
                    import re
                    title_match = re.search(r'<title>(.*?)</title>', response.text, re.IGNORECASE)
                    if title_match:
                        result['html_title'] = title_match.group(1)
            
            return result
            
        except requests.exceptions.Timeout:
            return {'error': '請求超時', 'timeout': self.timeout, 'url': url}
        except requests.exceptions.ConnectionError as e:
            return {'error': '連線失敗', 'message': str(e), 'url': url}
        except Exception as e:
            return {'error': '未預期的錯誤', 'message': str(e), 'url': url}
    
    def print_result(self, name: str, result: Dict[str, Any]):
        """
        列印測試結果
        
        Args:
            name: API 名稱
            result: 測試結果
        """
        print(f"\n{'='*60}")
        print(f"【{name}】")
        print(f"{'='*60}")
        
        if 'error' in result:
            print(f"[錯誤] {result['error']}")
            if 'message' in result:
                print(f"   訊息: {result['message']}")
            return
        
        print(f"狀態碼: {result['status_code']} {result['status_text']}")
        print(f"Content-Type: {result['content_type']}")
        print(f"是否為 JSON: {result['is_json']}")
        
        if result.get('wrapped'):
            level = result.get('wrapped_level', 1)
            print(f"   注意: 回應使用包裝格式 (code: {result.get('original_code')}, 包裝層級: {level})")
            if result.get('metadata'):
                print(f"   額外資訊: {json.dumps(result['metadata'], ensure_ascii=False)}")
        
        if result['is_json'] and result.get('data'):
            print(f"\n[成功] 成功取得資料")
            if isinstance(result['data'], list):
                print(f"   資料筆數: {len(result['data'])}")
                if len(result['data']) > 0:
                    print(f"\n第一筆資料範例:")
                    print(json.dumps(result['data'][0], ensure_ascii=False, indent=2))
                else:
                    print("   [警告] 資料為空陣列")
            elif isinstance(result['data'], dict):
                print(f"   資料欄位: {list(result['data'].keys())}")
                if 'code' in result['data'] and 'message' in result['data']:
                    print(f"\n[警告] API 錯誤回應:")
                    print(json.dumps(result['data'], ensure_ascii=False, indent=2))
                else:
                    print(f"\n資料內容:")
                    print(json.dumps(result['data'], ensure_ascii=False, indent=2)[:2000])
        elif not result['success']:
            print(f"\n[錯誤] API 回應錯誤")
            if result.get('error_text'):
                print(f"錯誤訊息: {result['error_text'][:500]}")
        else:
            print(f"\n[警告] 無資料或格式不符")
            if result.get('is_html'):
                print(f"   ⚠️ 回應為 HTML 格式（可能是登入頁面或錯誤頁面）")
                if result.get('html_title'):
                    print(f"   HTML 標題: {result['html_title']}")
                print(f"   💡 可能的原因：")
                print(f"      1. API 需要認證（session/cookie）")
                print(f"      2. 端點路徑不正確")
                print(f"      3. API 尚未實現或已變更")
                print(f"      4. 需要檢查 API 文件或聯繫 API 提供者")
            if result.get('text_preview'):
                print(f"\n回應內容預覽（前 1000 字元）:")
                print(result['text_preview'][:1000])
                if len(result.get('text_preview', '')) > 1000:
                    print(f"\n... (共 {len(result.get('text_preview', ''))} 字元，僅顯示前 1000 字元)")


def run_single_test(tester: CRMAPITester, invoice: str, ha_product_no: int = 1, 
                   contact_options: List[int] = [1, 2, 3], 
                   api_list: List[str] = ['contact', 'customer', 'custom'],
                   verbose: bool = False) -> Dict[str, Any]:
    """
    執行單一統編的測試
    
    Args:
        tester: CRMAPITester 實例
        invoice: 公司統編
        ha_product_no: HA 產品編號
        contact_options: 聯絡人類別列表
        api_list: 要測試的 API 列表
        verbose: 是否顯示詳細資訊
    
    Returns:
        測試結果字典
    """
    all_results = {}
    
    # 1. 測試聯絡人 API
    if 'contact' in api_list:
        if verbose:
            print("\n" + "="*60)
            print("開始測試聯絡人 API")
            print("="*60)
        
        contact_result = tester.test_endpoint(
            endpoint='/api/ha-crm/contact/get-specific-ha-contacts',
            method='POST',
            body={
                'invoice': invoice,
                'haProductNo': ha_product_no,
                'options': contact_options
            },
            verbose=verbose
        )
        if verbose:
            tester.print_result('聯絡人 API', contact_result)
        all_results['contact'] = contact_result
    
    # 2. 測試版更客戶 API
    if 'customer' in api_list:
        if verbose:
            print("\n" + "="*60)
            print("開始測試版更客戶 API")
            print("="*60)
        
        customer_result = tester.test_endpoint(
            endpoint='/api/ha-crm/customer-update/get-customer-updates',
            method='POST',
            body={
                'invoice': invoice
            },
            verbose=verbose
        )
        if verbose:
            tester.print_result('版更客戶 API', customer_result)
        all_results['customer'] = customer_result
    
    # 3. 測試客製紀錄 API
    if 'custom' in api_list:
        if verbose:
            print("\n" + "="*60)
            print("開始測試客製紀錄 API")
            print("="*60)
        
        custom_result = tester.test_endpoint(
            endpoint='/api/ha-crm/customize-record/get-customize-records',
            method='POST',
            body={
                'invoice': invoice
            },
            verbose=verbose
        )
        if verbose:
            tester.print_result('客製紀錄 API', custom_result)
        all_results['custom'] = custom_result
    
    return all_results


def print_summary(all_results: Dict[str, Any], invoice: str = None):
    """
    列印測試結果總結
    
    Args:
        all_results: 測試結果字典
        invoice: 公司統編（可選）
    """
    print("\n" + "="*60)
    print("測試結果總結" + (f" - 統編: {invoice}" if invoice else ""))
    print("="*60)
    
    api_names = {
        'contact': '聯絡人 API',
        'customer': '版更客戶 API',
        'custom': '客製紀錄 API'
    }
    
    for api_key, api_name in api_names.items():
        if api_key not in all_results:
            continue
            
        result = all_results[api_key]
        print(f"\n【{api_name}】")
        
        if 'error' in result:
            print(f"  [錯誤] {result['error']}")
        elif result.get('success') and result.get('is_json') and result.get('data'):
            data_type = type(result['data']).__name__
            if isinstance(result['data'], list):
                count = len(result['data'])
                print(f"  [成功] 成功 - 返回 {count} 筆資料 ({data_type})")
            else:
                print(f"  [成功] 成功 - 返回資料 ({data_type})")
        elif result.get('success'):
            print(f"  [警告] 成功但無資料或格式不符")
        else:
            print(f"  [錯誤] 失敗 - {result['status_code']} {result['status_text']}")


def main():
    """主函數"""
    parser = argparse.ArgumentParser(
        description='CRM API 測試腳本 - 擴充版本',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
範例：
  # 基本使用（預設統編 51712072）
  py test_crm_api_51712072.py
  
  # 指定統編
  py test_crm_api_51712072.py --invoice 51712072
  
  # 批次測試多個統編
  py test_crm_api_51712072.py --invoice 51712072,80161908,81757949
  
  # 指定產品編號和聯絡人類別
  py test_crm_api_51712072.py --invoice 51712072 --product-no 1 --contact-options 1,2,3
  
  # 只測試特定 API
  py test_crm_api_51712072.py --invoice 51712072 --api contact
  py test_crm_api_51712072.py --invoice 51712072 --api customer,custom
  
  # 輸出詳細報告
  py test_crm_api_51712072.py --invoice 51712072 --verbose
        """
    )
    
    parser.add_argument(
        '--invoice',
        type=str,
        default='51712072',
        help='公司統編（可多個，用逗號分隔，例如：51712072,80161908）'
    )
    
    parser.add_argument(
        '--product-no',
        type=int,
        default=1,
        help='HA 產品編號（預設：1=eHRMS）'
    )
    
    parser.add_argument(
        '--contact-options',
        type=str,
        default='1,2,3',
        help='聯絡人類別（逗號分隔，預設：1,2,3）'
    )
    
    parser.add_argument(
        '--api',
        type=str,
        default='contact,customer,custom',
        help='要測試的 API（逗號分隔，可選：contact, customer, custom，預設：全部）'
    )
    
    parser.add_argument(
        '--base-url',
        type=str,
        default='https://promgr.pro.104dc.com/promgr',
        help='API Base URL（預設：https://promgr.pro.104dc.com/promgr）'
    )
    
    parser.add_argument(
        '--timeout',
        type=int,
        default=10,
        help='請求超時時間（秒，預設：10）'
    )
    
    parser.add_argument(
        '--verbose',
        action='store_true',
        help='顯示詳細資訊'
    )
    
    parser.add_argument(
        '--output',
        type=str,
        help='輸出 JSON 檔案路徑（可選）'
    )
    
    args = parser.parse_args()
    
    # 解析參數
    invoices = [inv.strip() for inv in args.invoice.split(',')]
    contact_options = [int(opt.strip()) for opt in args.contact_options.split(',')]
    api_list = [api.strip() for api in args.api.split(',')]
    
    # API 設定
    BASE_URL = args.base_url
    TIMEOUT = args.timeout
    
    print("="*60)
    print("CRM API 測試腳本 - 擴充版本")
    print("="*60)
    print(f"Base URL: {BASE_URL}")
    print(f"測試統編: {', '.join(invoices)}")
    print(f"測試產品編號: {args.product_no} (eHRMS)")
    print(f"測試聯絡人類別: {contact_options}")
    print(f"測試 API: {', '.join(api_list)}")
    print(f"詳細模式: {'開啟' if args.verbose else '關閉'}")
    
    # 建立測試器
    tester = CRMAPITester(BASE_URL, TIMEOUT)
    
    # 儲存所有測試結果
    all_results_by_invoice = {}
    
    # 批次測試多個統編
    for invoice in invoices:
        print("\n" + "="*60)
        print(f"測試統編: {invoice}")
        print("="*60)
        
        results = run_single_test(
            tester=tester,
            invoice=invoice,
            ha_product_no=args.product_no,
            contact_options=contact_options,
            api_list=api_list,
            verbose=args.verbose
        )
        
        all_results_by_invoice[invoice] = results
        
        # 顯示總結
        if not args.verbose:
            print_summary(results, invoice)
    
    # 顯示整體總結
    if len(invoices) > 1:
        print("\n" + "="*60)
        print("整體測試結果總結")
        print("="*60)
        for invoice, results in all_results_by_invoice.items():
            print_summary(results, invoice)
    
    # 儲存結果到 JSON 檔案
    if args.output or not args.output:
        try:
            output_data = {
                'test_time': datetime.now().isoformat(),
                'base_url': BASE_URL,
                'test_params': {
                    'invoices': invoices,
                    'product_no': args.product_no,
                    'contact_options': contact_options,
                    'api_list': api_list
                },
                'results': all_results_by_invoice
            }
            
            output_file = args.output or f'data/crm_api_test_{"_".join(invoices)}_results.json'
            os.makedirs(os.path.dirname(output_file), exist_ok=True)
            
            with open(output_file, 'w', encoding='utf-8') as f:
                json.dump(output_data, f, ensure_ascii=False, indent=2)
            
            print(f"\n[成功] 測試結果已儲存至: {output_file}")
        except Exception as e:
            print(f"\n[警告] 無法儲存測試結果: {e}")
    


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        print("\n\n[警告] 測試被使用者中斷")
        sys.exit(1)
    except Exception as e:
        print(f"\n\n[錯誤] 發生未預期的錯誤: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
