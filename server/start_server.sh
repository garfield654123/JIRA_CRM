#!/bin/bash

echo "========================================"
echo "CRM API 代理伺服器啟動腳本"
echo "========================================"
echo ""

# 檢查 Python 是否安裝
if ! command -v python3 &> /dev/null; then
    echo "[錯誤] 未找到 Python3，請先安裝 Python"
    exit 1
fi

# 檢查是否已安裝依賴
echo "檢查依賴套件..."
if ! python3 -c "import flask" 2>/dev/null; then
    echo "安裝依賴套件..."
    pip3 install flask flask-cors requests
fi

echo ""
echo "啟動伺服器..."
echo "預設監聽: http://localhost:5000"
echo "按 Ctrl+C 停止伺服器"
echo ""

cd "$(dirname "$0")"
python3 crm_proxy_server.py
