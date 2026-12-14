#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"

command -v node >/dev/null || { echo "需要 Node.js 22+"; exit 1; }
echo "Node $(node -v)"

npm install --no-audit --no-fund
npm run build

if [ ! -d data/thumbs ] || [ -z "$(ls -A data/thumbs 2>/dev/null)" ]; then
  if command -v python3 >/dev/null && python3 -c "import PIL" 2>/dev/null; then
    echo "生成题图缩略图…"
    npm run thumbs
  else
    echo "跳过缩略图（缺 python3 + Pillow）；题库会回退到原图"
  fi
fi

echo "完成。运行 ./start.sh 然后打开 http://127.0.0.1:5180"
