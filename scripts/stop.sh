#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
if ! is_running; then
  echo "未发现由此项目启动的 $PORT 端口服务。"
  exit 0
fi
kill "$pid"
for ((attempt=0; attempt<100; attempt++)); do
  sleep 0.2
  if ! is_running; then
    rm -f "$pid_file"
    echo "已停止 $url/"
    exit 0
  fi
done
echo "服务未在预期时间内退出，请检查 $log_file。" >&2
exit 1
