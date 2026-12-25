#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
if is_running; then
  echo "服务正在运行 $url/"
  exit 0
fi
if [[ ! -f backend/target/energy.jar ]]; then
  echo '未找到后端程序，请先运行 ./scripts/build.sh。' >&2
  exit 1
fi
if command -v lsof >/dev/null && lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null; then
  echo "端口 $PORT 已在使用，请通过 PORT 指定其他端口。" >&2
  exit 1
fi
use_jdk8
mkdir -p .run
# Only this Java process uses the optional local trust store.
set --
if [[ -r .run/ontology-trust.jks ]]; then
  set -- "-Djavax.net.ssl.trustStore=$PWD/.run/ontology-trust.jks" -Djavax.net.ssl.trustStoreType=JKS
fi
nohup java "$@" "-Denergy.instance=$PWD/$pid_file" -jar backend/target/energy.jar > "$log_file" 2>&1 < /dev/null &
pid=$!
echo "$pid" > "$pid_file"
for ((attempt=0; attempt<150; attempt++)); do
  sleep 0.2
  if ! kill -0 "$pid" 2>/dev/null; then break; fi
  if curl --noproxy '*' -fs --max-time 2 "$url/api/health" >/dev/null; then
    echo "服务就绪 $url/  日志 $log_file"
    exit 0
  fi
done
if is_running; then kill "$pid"; fi
rm -f "$pid_file"
echo "启动失败，详见 $log_file" >&2
tail -n 25 "$log_file" >&2
exit 1
