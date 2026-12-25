#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
./scripts/start.sh
open "http://127.0.0.1:${PORT:-8080}/"
