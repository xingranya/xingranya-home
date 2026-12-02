#!/bin/bash
# 双击即写博客：若本地统一后台已运行则直接打开“新建博客文章”，否则自动拉起后打开
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
HOME_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
URL="http://127.0.0.1:3000/admin?action=new-blog"

if curl -fsS "http://127.0.0.1:3000/admin/api/workspace" >/dev/null 2>&1; then
  echo "统一创作台已在运行，正在打开新建博客文章页…"
  open "$URL"
  exit 0
fi

cd "$HOME_DIR"
echo "正在启动星苒鸭双站创作台（主页 3000 + 博客 4000）…"
(
  for _ in $(seq 1 40); do
    if curl -fsS "http://127.0.0.1:3000/admin/api/workspace" >/dev/null 2>&1; then
      open "$URL"
      exit 0
    fi
    sleep 0.5
  done
) &

exec npm run admin
