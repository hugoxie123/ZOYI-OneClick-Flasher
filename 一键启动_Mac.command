#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
echo "============================================================"
echo "  ZOYI-OneClick-Flasher · 众仪全系一键自动刷机本地引擎"
echo "  严格仅监听 127.0.0.1，支持自动识盘与 SHA-256 读回核验"
echo "============================================================"
if command -v python3 >/dev/null 2>&1; then
  exec python3 "./server.py"
else
  echo "[错误] 未检测到 python3，请安装 Python 3 或直接用 Chrome/Edge 打开离线单文件版。"
  read -r -p "按回车键退出..."
  exit 1
fi
