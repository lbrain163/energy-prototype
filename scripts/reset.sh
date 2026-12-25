#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
if ! is_running; then
  echo "请先使用 ./scripts/start.sh 启动 $PORT 端口服务。" >&2
  exit 1
fi
curl --noproxy '*' --max-time 30 -fsS -X POST "$url/api/reset"
echo
