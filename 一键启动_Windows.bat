@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================================
echo   ZOYI-OneClick-Flasher · 众仪全系一键自动刷机本地引擎
echo   严格仅监听 127.0.0.1，支持自动识盘与 SHA-256 读回核验
echo ============================================================
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 "%~dp0server.py"
  goto :end
)
where python >nul 2>nul
if %errorlevel%==0 (
  python "%~dp0server.py"
  goto :end
)
echo [错误] 未检测到 Python 3，请先从官网安装 Python 3 或直接使用 Chrome/Edge 打开 dist\ZOYI一键刷机中心_离线单文件版.html
pause
:end
