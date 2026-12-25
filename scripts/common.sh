#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

use_jdk8() {
  local home
  for home in "${JAVA_HOME:-}" /Library/Java/JavaVirtualMachines/*/Contents/Home; do
    if [[ -n "$home" && -x "$home/bin/javac" ]] && "$home/bin/javac" -version 2>&1 | grep -q '^javac 1\.8\.'; then
      export JAVA_HOME="$home"
      export PATH="$home/bin:$PATH"
      return
    fi
  done
  if ! javac -version 2>&1 | grep -q '^javac 1\.8\.'; then
    echo '请将 JAVA_HOME 指向 JDK 8 安装目录。' >&2
    exit 1
  fi
}

export PORT="${PORT:-8080}"
if [[ ! "$PORT" =~ ^[1-9][0-9]{0,4}$ ]] || (( PORT > 65535 )); then
  echo 'PORT 应为 1 至 65535 的整数。' >&2
  exit 1
fi
url="http://127.0.0.1:$PORT"
pid_file=".run/energy-$PORT.pid"
log_file=".run/energy-$PORT.log"
pid=""
if [[ -f "$pid_file" ]]; then
  pid=$(cat "$pid_file")
fi

# Do not signal an unrelated process if the OS has reused an old PID.
is_running() {
  [[ "$pid" =~ ^[1-9][0-9]*$ ]] && ps -p "$pid" -ww -o command= | grep -Fq -- "-Denergy.instance=$PWD/$pid_file -jar backend/target/energy.jar"
}
