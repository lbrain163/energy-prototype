#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
use_jdk8
npm ci --prefer-offline --no-audit --no-fund
npm run build
mvn -B -ntp -f backend/pom.xml clean package
