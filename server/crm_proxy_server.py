#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
CRM API 代理伺服器

這個伺服器作為 Chrome 擴充功能和 CRM API 之間的中間層，
使用 Python requests.Session() 自動處理 cookie 認證。

啟動方式：
    py server/crm_proxy_server.py

或指定 port：
    py server/crm_proxy_server.py --port 5000

預設監聽：http://localhost:5000
"""

import requests
import json
import sys
import os
import argparse
from flask import Flask, request, jsonify
from flask_cors import CORS
from typing import Dict, Any, Optional

# 設定 Windows 終端機 UTF-8 編碼
if sys.platform == 'win32':
    os.system('chcp 65001 > nul 2>&1')
    sys.stdout.reconfigure(encoding='utf-8') if hasattr(sys.stdout, 'reconfigure') else None
    sys.stderr.reconfigure(encoding='utf-8') if hasattr(sys.stderr, 'reconfigure') else None

app = Flask(__name__)
CORS(app)  # 允許跨域請求

# CRM API 設定
CRM_BASE_URL = 'https://promgr.pro.104dc.com'
CRM_TIMEOUT = 10

# 全域 Session（自動處理 cookie）
session = requests.Session()
session.headers.update({
    'Accept': 'application/json',
    'Content-Type': 'application/json'
})


def process_wrapped_response(data: Dict[str, Any]) -> Any:
    """
    處理 CRM API 的包裝格式回應
    
    Args:
        data: API 回應的 JSON 資料
        
    Returns:
        處理後的資料
    """
    if isinstance(data, dict) and 'code' in data:
        # 檢查是否有錯誤碼
        if data.get('code') != 200 and data.get('code') is not None:
            error_msg = data.get('message') or data.get('error') or f"API 返回錯誤碼: {data.get('code')}"
            raise ValueError(error_msg)
        
        if 'data' in data:
            inner_data = data['data']
            
            # 檢查內層 data 是否還有 data 屬性（陣列）
            if isinstance(inner_data, dict) and 'data' in inner_data:
                if isinstance(inner_data['data'], list):
                    # 聯絡人、版更客戶、客製紀錄 API 格式：{"code": 200, "data": {"invoice": "...", "data": [...]}}
                    return inner_data['data']  # 返回實際的陣列資料
                else:
                    return inner_data
            
            # 如果 innerData 本身就是陣列，直接返回
            if isinstance(inner_data, list):
                return inner_data
            
            # 否則返回 innerData 物件
            return inner_data
    
    return data


@app.route('/health', methods=['GET'])
def health_check():
    """健康檢查端點"""
    return jsonify({
        'status': 'ok',
        'message': 'CRM Proxy Server is running',
        'crm_base_url': CRM_BASE_URL
    })


@app.route('/api/crm/<path:endpoint>', methods=['POST'])
def proxy_crm_api(endpoint: str):
    """
    代理 CRM API 呼叫
    
    Args:
        endpoint: CRM API 端點路徑（例如：promgr/api/ha-crm/contact/get-specific-ha-contacts）
    
    Returns:
        JSON 回應
    """
    try:
        # 取得請求 body
        body = request.get_json() or {}
        
        # 從請求標頭取得 Cookie（從 Chrome Extension 傳遞過來的）
        cookie_header = request.headers.get('X-Cookie') or request.headers.get('Cookie')
        
        # 構建完整 URL
        if not endpoint.startswith('/'):
            endpoint = '/' + endpoint
        url = f"{CRM_BASE_URL}{endpoint}"
        
        print(f"[Proxy] 代理請求: POST {url}")
        print(f"[Proxy] 請求 Body: {json.dumps(body, ensure_ascii=False, indent=2)}")
        
        # 準備請求標頭
        headers = {
            'Accept': 'application/json',
            'Content-Type': 'application/json'
        }
        
        # 如果有 cookie，設定到標頭中
        if cookie_header:
            headers['Cookie'] = cookie_header
            print(f"[Proxy] 使用 Cookie: {cookie_header[:100]}...")  # 只顯示前 100 字元
        
        # 發送請求到 CRM API
        response = session.post(
            url,
            json=body,
            headers=headers,
            timeout=CRM_TIMEOUT
        )
        
        print(f"[Proxy] 回應狀態: {response.status_code} {response.reason}")
        print(f"[Proxy] Content-Type: {response.headers.get('Content-Type', 'unknown')}")
        
        # 處理回應
        if response.status_code >= 200 and response.status_code < 300:
            try:
                data = response.json()
                # 處理包裝格式
                processed_data = process_wrapped_response(data)
                
                return jsonify({
                    'success': True,
                    'data': processed_data,
                    'status_code': response.status_code
                })
            except json.JSONDecodeError:
                return jsonify({
                    'success': False,
                    'error': '無法解析 JSON 回應',
                    'response_text': response.text[:500],
                    'status_code': response.status_code
                }), 500
        else:
            # 錯誤回應
            error_message = f"API 呼叫失敗: {response.status_code} {response.reason}"
            try:
                error_data = response.json()
                if 'message' in error_data:
                    error_message += f" - {error_data['message']}"
                elif 'error' in error_data:
                    error_message += f" - {error_data['error']}"
            except:
                error_message += f" - {response.text[:200]}"
            
            return jsonify({
                'success': False,
                'error': error_message,
                'status_code': response.status_code
            }), response.status_code
            
    except requests.exceptions.Timeout:
        return jsonify({
            'success': False,
            'error': '請求逾時'
        }), 504
    except requests.exceptions.ConnectionError:
        return jsonify({
            'success': False,
            'error': '無法連接到 CRM API 伺服器'
        }), 503
    except Exception as e:
        print(f"[Proxy] 錯誤: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({
            'success': False,
            'error': f'伺服器錯誤: {str(e)}'
        }), 500


@app.route('/api/crm/contacts', methods=['POST'])
def get_contacts():
    """
    查詢聯絡人 API（便利端點）
    
    請求 Body:
        {
            "invoice": "51712072",
            "haProductNo": 1,
            "options": [1]
        }
        
    聯絡人類別（haProductNo=1, eHRMS）:
        1: 主要聯絡窗口
        2: 版更聯絡人
        3: 法令聯絡人
        4: 桌曆寄送對象
        5: 滿意度寄送對象
        6: 決策者
        7: 發票收件人
        8: MA聯絡人
        9: MA發票收件人
    """
    body = request.get_json() or {}
    
    # 驗證必填欄位
    if not body.get('invoice'):
        return jsonify({
            'success': False,
            'error': 'invoice 為必填欄位'
        }), 400
    
    # 設定預設值
    if 'haProductNo' not in body:
        body['haProductNo'] = 1
    if 'options' not in body:
        body['options'] = [1]  # 只查詢主要聯絡窗口
    
    return proxy_crm_api('promgr/api/ha-crm/contact/get-specific-ha-contacts')


@app.route('/api/crm/customer-info', methods=['POST'])
def get_customer_info():
    """
    查詢版更客戶資訊 API（便利端點）
    
    請求 Body:
        {
            "invoice": "51712072"
        }
    """
    body = request.get_json() or {}
    
    # 驗證必填欄位
    if not body.get('invoice'):
        return jsonify({
            'success': False,
            'error': 'invoice 為必填欄位'
        }), 400
    
    return proxy_crm_api('promgr/api/ha-crm/customer-update/get-customer-updates')


@app.route('/api/crm/custom-records', methods=['POST'])
def get_custom_records():
    """
    查詢客製紀錄 API（便利端點）
    
    請求 Body:
        {
            "invoice": "51712072"
        }
    """
    body = request.get_json() or {}
    
    # 驗證必填欄位
    if not body.get('invoice'):
        return jsonify({
            'success': False,
            'error': 'invoice 為必填欄位'
        }), 400
    
    return proxy_crm_api('promgr/api/ha-crm/customize-record/get-customize-records')


def main():
    """主函數"""
    parser = argparse.ArgumentParser(description='CRM API 代理伺服器')
    parser.add_argument('--port', type=int, default=5000, help='伺服器監聽端口（預設: 5000）')
    parser.add_argument('--host', type=str, default='127.0.0.1', help='伺服器監聽地址（預設: 127.0.0.1）')
    parser.add_argument('--debug', action='store_true', help='啟用除錯模式')
    
    args = parser.parse_args()
    
    print("=" * 80)
    print("CRM API 代理伺服器")
    print("=" * 80)
    print(f"監聽地址: http://{args.host}:{args.port}")
    print(f"CRM Base URL: {CRM_BASE_URL}")
    print(f"除錯模式: {'啟用' if args.debug else '停用'}")
    print()
    print("API 端點:")
    print(f"  - GET  http://{args.host}:{args.port}/health")
    print(f"  - POST http://{args.host}:{args.port}/api/crm/<endpoint>")
    print(f"  - POST http://{args.host}:{args.port}/api/crm/contacts")
    print(f"  - POST http://{args.host}:{args.port}/api/crm/customer-info")
    print(f"  - POST http://{args.host}:{args.port}/api/crm/custom-records")
    print()
    print("使用方式:")
    print("  1. 確保已登入到 https://promgr.pro.104dc.com/promgr/")
    print("  2. 在 Chrome 擴充功能設定中設定代理伺服器地址")
    print("  3. 使用擴充功能查詢 CRM 資料")
    print("=" * 80)
    print()
    
    app.run(host=args.host, port=args.port, debug=args.debug)


if __name__ == '__main__':
    main()
