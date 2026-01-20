@echo off
chcp 65001 > nul
echo ========================================
echo CRM API 代理伺服器啟動腳本
echo ========================================
echo.

REM 檢查 Python 是否安裝
python --version >nul 2>&1
if errorlevel 1 (
    echo [錯誤] 未找到 Python，請先安裝 Python
    pause
    exit /b 1
)

REM 檢查是否已安裝依賴
echo 檢查依賴套件...
pip show flask >nul 2>&1
if errorlevel 1 (
    echo 安裝依賴套件...
    pip install flask flask-cors requests
)

echo.
echo 啟動伺服器...
echo 預設監聽: http://localhost:5000
echo 按 Ctrl+C 停止伺服器
echo.

cd /d %~dp0
python crm_proxy_server.py

pause
