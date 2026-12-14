#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
if [ -f .pid ]; then
  PID="$(cat .pid)"
  if kill -0 "$PID" 2>/dev/null; then
    kill "$PID" 2>/dev/null || true
    sleep 0.5
    kill -9 "$PID" 2>/dev/null || true
    echo "已停止（pid $PID）"
  fi
  rm -f .pid
else
  echo "没有 .pid，可能没在运行"
fi
