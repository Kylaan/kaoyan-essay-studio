#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"

if [ -f .pid ] && kill -0 "$(cat .pid)" 2>/dev/null; then
  echo "已在运行（pid $(cat .pid)）"
  exit 0
fi

if [ ! -d node_modules ]; then
  echo "首次运行，先安装依赖…"
  npm install --no-audit --no-fund
fi

setsid node server/index.mjs >> "$DIR/server.log" 2>&1 &
echo $! > .pid
sleep 1.2

PORT="$(node -e "const c=require('fs').readFileSync('config.json','utf8');console.log(JSON.parse(c).port||5180)")"
if curl -sf "http://127.0.0.1:${PORT}/api/health" >/dev/null; then
  echo "已启动：http://127.0.0.1:${PORT}（pid $(cat .pid)）"
else
  echo "启动失败，看 server.log"
  tail -20 server.log || true
  exit 1
fi
